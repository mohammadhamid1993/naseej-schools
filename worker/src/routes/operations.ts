import { hasPermission } from '../../../shared/permissions';
import { getAuthorizedStudentIdsForUser, requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import {
  decryptBackupText,
  encryptBackupText,
  generateRandomToken,
  sha256Hex,
} from '../lib/crypto';
import { invalidateSchoolConfigCache } from '../lib/kv';
import { errorResponse, jsonResponse, type RequestContext, type WorkerEnv } from '../types';

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_UPLOAD_CATEGORIES = new Set([
  'school_branding',
  'student_photo',
  'homework_attachment',
  'announcement_attachment',
  'document',
  'general',
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function runBackupSnapshot(
  env: WorkerEnv,
  backupType: 'manual' | 'scheduled_daily',
  actorName: string
): Promise<{
  id: number;
  checksumSha256: string;
  recordsCount: number;
  r2ObjectsCount: number;
  sizeBytes: number;
  isEncrypted: number;
}> {
  const tables = [
    'school_config',
    'academic_years',
    'stages',
    'grades',
    'sections',
    'subjects',
    'users',
    'students',
    'student_academic_records',
    'parent_students',
    'staff_profiles',
    'teacher_assignments',
    'staff_leaves',
    'attendance_records',
    'attendance_logs',
    'exam_types',
    'student_grades',
    'homeworks',
    'timetable_slots',
    'exam_schedules',
    'behavior_records',
    'tuition_plans',
    'financial_ledger',
    'salary_records',
    'announcements',
    'announcement_reads',
    'admin_messages',
    'notifications',
    'r2_objects_meta',
    'audit_logs',
  ];

  const databaseDump: Record<string, unknown[]> = {};
  let recordsCount = 0;

  for (const tbl of tables) {
    const res = await env.DB.prepare(`SELECT * FROM ${tbl}`).all();
    databaseDump[tbl] = res.results;
    recordsCount += res.results.length;
  }

  // Include R2 files metadata + base64 payloads for non-backup objects so restore covers both D1 and R2!
  const r2List = await env.BUCKET.list({ prefix: 'uploads/' });
  const r2Files: Array<{ key: string; contentType: string; base64: string }> = [];

  for (const objMeta of r2List.objects) {
    const obj = await env.BUCKET.get(objMeta.key);
    if (obj) {
      const buf = new Uint8Array(await obj.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      r2Files.push({
        key: objMeta.key,
        contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
        base64: btoa(bin),
      });
    }
  }

  const instanceCode = env.SCHOOL_INSTANCE_CODE || 'AL_MUMAYIZEEN_01';
  const createdAt = new Date().toISOString();
  const bundlePayload = {
    version: '1.0',
    instanceCode,
    createdAt,
    backupType,
    database: databaseDump,
    r2Files,
  };

  const plainJsonStr = JSON.stringify(bundlePayload);
  const encKey = env.BACKUP_ENCRYPTION_KEY?.trim();
  let storedStr = plainJsonStr;
  let isEncrypted = 0;

  if (encKey) {
    const envelope = await encryptBackupText(plainJsonStr, encKey);
    storedStr = JSON.stringify({
      ...envelope,
      instanceCode,
      createdAt,
      backupType,
    });
    isEncrypted = 1;
  }

  const checksumSha256 = await sha256Hex(storedStr);
  const bytes = new TextEncoder().encode(storedStr);
  const r2Key = `backups/naseej-backup-${Date.now()}.json`;

  await env.BUCKET.put(r2Key, bytes, { httpMetadata: { contentType: 'application/json' } });

  const ins = await env.DB.prepare(
    `INSERT INTO backups (backup_type, checksum_sha256, records_count, r2_objects_count, size_bytes, r2_key, is_encrypted, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(backupType, checksumSha256, recordsCount, r2Files.length, bytes.byteLength, r2Key, isEncrypted, actorName)
    .run();

  return {
    id: ins.meta.last_row_id,
    checksumSha256,
    recordsCount,
    r2ObjectsCount: r2Files.length,
    sizeBytes: bytes.byteLength,
    isEncrypted,
  };
}

async function unwrapBackupPayload(
  rawText: string,
  env: WorkerEnv
): Promise<{
  version: string;
  instanceCode: string;
  createdAt: string;
  backupType: string;
  database: Record<string, Array<Record<string, unknown>>>;
  r2Files?: Array<{ key: string; contentType: string; base64: string }>;
}> {
  const parsed = JSON.parse(rawText) as {
    encrypted?: boolean;
    iv?: string;
    ciphertext?: string;
    database?: Record<string, Array<Record<string, unknown>>>;
    r2Files?: Array<{ key: string; contentType: string; base64: string }>;
  };

  if (parsed.encrypted && parsed.iv && parsed.ciphertext) {
    const encKey = env.BACKUP_ENCRYPTION_KEY?.trim();
    if (!encKey) {
      throw new Error('BACKUP_ENCRYPTION_KEY_MISSING');
    }
    const decrypted = await decryptBackupText(
      { encrypted: true, iv: parsed.iv, ciphertext: parsed.ciphertext },
      encKey
    );
    return JSON.parse(decrypted);
  }

  return parsed as {
    version: string;
    instanceCode: string;
    createdAt: string;
    backupType: string;
    database: Record<string, Array<Record<string, unknown>>>;
    r2Files?: Array<{ key: string; contentType: string; base64: string }>;
  };
}

export async function handleOperationRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  // ===================== 1. EXECUTIVE DASHBOARD =====================
  if (path === '/api/dashboard/executive' && method === 'GET') {
    const err = requirePermission(user, 'dashboard.view_executive');
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const dateFilter = url.searchParams.get('date') || new Date().toISOString().slice(0, 10);

    const totalStudents = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM student_academic_records sar
       JOIN students s ON s.id = sar.student_id
       WHERE sar.academic_year_id = ? AND s.status = 'active'`
    )
      .bind(yearId)
      .first<{ cnt: number }>();

    const byStage = await env.DB.prepare(
      `SELECT st.name_ar as stageNameAr, COUNT(*) as count
       FROM student_academic_records sar
       JOIN stages st ON st.id = sar.stage_id
       WHERE sar.academic_year_id = ?
       GROUP BY st.id ORDER BY st.sort_order ASC`
    )
      .bind(yearId)
      .all();

    const byGrade = await env.DB.prepare(
      `SELECT g.name_ar as gradeNameAr, COUNT(*) as count
       FROM student_academic_records sar
       JOIN grades g ON g.id = sar.grade_id
       WHERE sar.academic_year_id = ?
       GROUP BY g.id ORDER BY g.sort_order ASC`
    )
      .bind(yearId)
      .all();

    const todayAttendance = await env.DB.prepare(
      `SELECT
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as presentCount,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absentCount,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as lateCount,
        COUNT(*) as totalMarked
       FROM attendance_records WHERE academic_year_id = ? AND attendance_date = ?`
    )
      .bind(yearId, dateFilter)
      .first<{ presentCount: number; absentCount: number; lateCount: number; totalMarked: number }>();

    const attendanceTrend = await env.DB.prepare(
      `SELECT attendance_date as date,
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
              SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late
       FROM attendance_records WHERE academic_year_id = ?
       GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 14`
    )
      .bind(yearId)
      .all();

    const staffCounts = await env.DB.prepare(
      `SELECT
        SUM(CASE WHEN staff_type = 'teacher' THEN 1 ELSE 0 END) as teachersCount,
        SUM(CASE WHEN staff_type != 'teacher' THEN 1 ELSE 0 END) as employeesCount,
        COUNT(*) as totalStaff
       FROM staff_profiles WHERE status != 'inactive'`
    ).first();

    const leavesCount = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM staff_leaves`).first<{ cnt: number }>();
    const announcementsCount = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM announcements WHERE academic_year_id = ?`
    )
      .bind(yearId)
      .first<{ cnt: number }>();

    const finance = await env.DB.prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'tuition_payment' AND status = 'approved' THEN amount ELSE 0 END), 0) as collectedTuition,
        COALESCE(SUM(CASE WHEN entry_type = 'other_revenue' AND status = 'approved' THEN amount ELSE 0 END), 0) as otherRevenue,
        COALESCE(SUM(CASE WHEN entry_type = 'expense' AND status = 'approved' THEN amount ELSE 0 END), 0) as expenses,
        COALESCE(SUM(CASE WHEN entry_type = 'salary_payment' AND status = 'approved' THEN amount ELSE 0 END), 0) as salariesPaid,
        COALESCE(SUM(CASE WHEN direction = 'in' AND status = 'approved' THEN amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN direction = 'out' AND status = 'approved' THEN amount ELSE 0 END), 0) as cashboxBalance
       FROM financial_ledger WHERE academic_year_id = ?`
    )
      .bind(yearId)
      .first<{
        collectedTuition: number;
        otherRevenue: number;
        expenses: number;
        salariesPaid: number;
        cashboxBalance: number;
      }>();

    const expectedTuition = await env.DB.prepare(
      `SELECT COALESCE(SUM(total_amount - discount_amount), 0) as totalNet FROM tuition_plans WHERE academic_year_id = ?`
    )
      .bind(yearId)
      .first<{ totalNet: number }>();

    const gradeStats = await env.DB.prepare(
      `SELECT
        SUM(CASE WHEN score >= passing_score THEN 1 ELSE 0 END) as passedEntries,
        SUM(CASE WHEN score < passing_score THEN 1 ELSE 0 END) as failedEntries,
        SUM(CASE WHEN is_approved = 1 THEN 1 ELSE 0 END) as approvedEntries,
        COUNT(*) as totalEntries
       FROM student_grades WHERE academic_year_id = ?`
    )
      .bind(yearId)
      .first<{ passedEntries: number; failedEntries: number; approvedEntries: number; totalEntries: number }>();

    const [absentStudents, lowSections, overduePlans] = await Promise.all([
      env.DB.prepare(
        `SELECT ar.student_id as studentId, s.full_name as studentName, COUNT(*) as absentCount
         FROM attendance_records ar
         JOIN students s ON s.id = ar.student_id
         WHERE ar.academic_year_id = ? AND ar.status = 'absent' AND s.status = 'active'
         GROUP BY ar.student_id
         HAVING COUNT(*) >= 3
         ORDER BY absentCount DESC LIMIT 5`
      )
        .bind(yearId)
        .all<{ studentId: number; studentName: string; absentCount: number }>(),
      env.DB.prepare(
        `SELECT sub.name_ar as subjectNameAr, g.name_ar as gradeNameAr,
                COUNT(*) as totalCount,
                SUM(CASE WHEN sg.score < sg.passing_score THEN 1 ELSE 0 END) as failCount
         FROM student_grades sg
         JOIN subjects sub ON sub.id = sg.subject_id
         JOIN grades g ON g.id = sub.grade_id
         WHERE sg.academic_year_id = ?
         GROUP BY sg.subject_id
         HAVING COUNT(*) >= 3 AND (SUM(CASE WHEN sg.score < sg.passing_score THEN 1 ELSE 0 END) * 1.0 / COUNT(*)) >= 0.3
         ORDER BY failCount DESC LIMIT 3`
      )
        .bind(yearId)
        .all<{ subjectNameAr: string; gradeNameAr: string; totalCount: number; failCount: number }>(),
      env.DB.prepare(
        `SELECT tp.student_id as studentId, s.full_name as studentName,
                ((tp.total_amount - tp.discount_amount) - COALESCE((
                  SELECT SUM(fl.amount) FROM financial_ledger fl
                  WHERE fl.student_id = tp.student_id AND fl.academic_year_id = tp.academic_year_id
                    AND fl.entry_type = 'tuition_payment' AND fl.status = 'approved'
                ), 0)) as remaining
         FROM tuition_plans tp
         JOIN students s ON s.id = tp.student_id
         WHERE tp.academic_year_id = ? AND s.status = 'active'`
      )
        .bind(yearId)
        .all<{ studentId: number; studentName: string; remaining: number }>(),
    ]);

    const overdueCount = overduePlans.results.filter((p) => p.remaining > 0).length;
    const totalRevenue = (finance?.collectedTuition ?? 0) + (finance?.otherRevenue ?? 0);
    const totalOutflow = (finance?.expenses ?? 0) + (finance?.salariesPaid ?? 0);
    const expenseRatio = totalRevenue > 0 ? Math.round((totalOutflow / totalRevenue) * 100) : 0;

    const earlyWarnings: Array<{
      id: string;
      severity: 'high' | 'medium';
      category: 'attendance' | 'grades' | 'finance';
      titleAr: string;
      titleEn: string;
      detailAr: string;
      detailEn: string;
      studentId?: number;
      targetNav: 'attendance' | 'exams' | 'finance' | 'students';
    }> = [];

    for (const st of absentStudents.results) {
      earlyWarnings.push({
        id: `att-${st.studentId}`,
        severity: st.absentCount >= 5 ? 'high' : 'medium',
        category: 'attendance',
        titleAr: `تكرر غياب: ${st.studentName}`,
        titleEn: `Repeated Absence: ${st.studentName}`,
        detailAr: `سجّل ${st.absentCount} أيام غياب خلال السنة الدراسية`,
        detailEn: `${st.absentCount} recorded absences this year`,
        studentId: st.studentId,
        targetNav: 'attendance',
      });
    }

    for (const sec of lowSections.results) {
      const failPct = Math.round((sec.failCount / sec.totalCount) * 100);
      earlyWarnings.push({
        id: `grd-${sec.subjectNameAr}-${sec.gradeNameAr}`,
        severity: failPct >= 45 ? 'high' : 'medium',
        category: 'grades',
        titleAr: `تعثر في ${sec.subjectNameAr} (${sec.gradeNameAr})`,
        titleEn: `Low Mastery: ${sec.subjectNameAr}`,
        detailAr: `نسبة الرسوب ${failPct}% (${sec.failCount} من ${sec.totalCount} تقييم)`,
        detailEn: `${failPct}% below passing score`,
        targetNav: 'exams',
      });
    }

    if (overdueCount > 0) {
      earlyWarnings.push({
        id: 'fin-overdue',
        severity: overdueCount >= 10 ? 'high' : 'medium',
        category: 'finance',
        titleAr: `${overdueCount} طالب بذمة أقساط غير مسددة`,
        titleEn: `${overdueCount} student(s) with unpaid tuition`,
        detailAr: `إجمالي المتبقي ${Math.max(0, (expectedTuition?.totalNet ?? 0) - (finance?.collectedTuition ?? 0)).toLocaleString()} د.ع`,
        detailEn: `Total due: ${Math.max(0, (expectedTuition?.totalNet ?? 0) - (finance?.collectedTuition ?? 0)).toLocaleString()} IQD`,
        targetNav: 'finance',
      });
    }

    if (totalRevenue > 0 && expenseRatio >= 85) {
      earlyWarnings.push({
        id: 'fin-burn',
        severity: expenseRatio >= 100 ? 'high' : 'medium',
        category: 'finance',
        titleAr: `ارتفاع نسبة المصروفات (${expenseRatio}% من الإيرادات)`,
        titleEn: `High Expense Ratio (${expenseRatio}%)`,
        detailAr: `المصروفات والرواتب ${totalOutflow.toLocaleString()} د.ع مقابل إيرادات ${totalRevenue.toLocaleString()} د.ع`,
        detailEn: `Outflow ${totalOutflow.toLocaleString()} vs Revenue ${totalRevenue.toLocaleString()}`,
        targetNav: 'finance',
      });
    }

    return jsonResponse({
      students: {
        total: totalStudents?.cnt ?? 0,
        byStage: byStage.results,
        byGrade: byGrade.results,
        passedEntries: gradeStats?.passedEntries ?? 0,
        failedEntries: gradeStats?.failedEntries ?? 0,
        approvedEntries: gradeStats?.approvedEntries ?? 0,
        totalGradeEntries: gradeStats?.totalEntries ?? 0,
      },
      attendance: {
        date: dateFilter,
        present: todayAttendance?.presentCount ?? 0,
        absent: todayAttendance?.absentCount ?? 0,
        late: todayAttendance?.lateCount ?? 0,
        totalMarked: todayAttendance?.totalMarked ?? 0,
        trend: attendanceTrend.results.reverse(),
      },
      finance: {
        collectedTuition: finance?.collectedTuition ?? 0,
        outstandingDebts: Math.max(0, (expectedTuition?.totalNet ?? 0) - (finance?.collectedTuition ?? 0)),
        totalRevenue,
        expenses: finance?.expenses ?? 0,
        salariesPaid: finance?.salariesPaid ?? 0,
        cashboxBalance: finance?.cashboxBalance ?? 0,
        overdueStudentsCount: overdueCount,
      },
      admin: {
        staff: staffCounts,
        leavesCount: leavesCount?.cnt ?? 0,
        announcementsCount: announcementsCount?.cnt ?? 0,
      },
      earlyWarnings,
    });
  }

  // ===================== 2. GLOBAL ADVANCED SEARCH =====================
  if (path === '/api/search' && method === 'GET') {
    const err = requirePermission(user, 'search.global');
    if (err) return err;

    const q = url.searchParams.get('q')?.trim() ?? '';
    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const stageId = url.searchParams.get('stageId');
    const gradeId = url.searchParams.get('gradeId');
    const sectionId = url.searchParams.get('sectionId');

    if (q.length < 1 && !stageId && !gradeId && !sectionId) {
      return jsonResponse({ students: [], parents: [], staff: [], ledger: [], announcements: [] });
    }

    const like = `%${q}%`;

    let stuSql = `
      SELECT s.id, s.school_code as schoolCode, s.full_name as fullName, s.phone, s.status,
             g.name_ar as gradeNameAr, sec.name as sectionName
      FROM students s
      JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
      JOIN grades g ON g.id = sar.grade_id
      JOIN sections sec ON sec.id = sar.section_id
      WHERE (s.full_name LIKE ? OR s.school_code LIKE ? OR s.phone LIKE ?)
    `;
    const stuBind: unknown[] = [yearId, like, like, like];
    if (stageId) {
      stuSql += ` AND sar.stage_id = ?`;
      stuBind.push(Number(stageId));
    }
    if (gradeId) {
      stuSql += ` AND sar.grade_id = ?`;
      stuBind.push(Number(gradeId));
    }
    if (sectionId) {
      stuSql += ` AND sar.section_id = ?`;
      stuBind.push(Number(sectionId));
    }
    stuSql += ` LIMIT 30`;
    const students = await env.DB.prepare(stuSql).bind(...stuBind).all();

    const parents =
      user!.role === 'principal' || user!.role === 'vice_admin' || user!.role === 'accountant'
        ? await env.DB.prepare(
            `SELECT id, full_name as fullName, phone FROM users WHERE role = 'parent' AND (full_name LIKE ? OR phone LIKE ?) LIMIT 20`
          )
            .bind(like, like)
            .all()
        : { results: [] };

    const staff = await env.DB.prepare(
      `SELECT id, full_name as fullName, phone, job_title as jobTitle, specialty
       FROM staff_profiles WHERE full_name LIKE ? OR phone LIKE ? OR job_title LIKE ? LIMIT 20`
    )
      .bind(like, like, like)
      .all();

    const ledger =
      user!.role === 'principal' || user!.role === 'accountant'
        ? await env.DB.prepare(
            `SELECT id, receipt_number as receiptNumber, entry_type as entryType, amount, beneficiary, description, entry_date as entryDate
             FROM financial_ledger
             WHERE academic_year_id = ? AND (receipt_number LIKE ? OR beneficiary LIKE ? OR description LIKE ?)
             ORDER BY id DESC LIMIT 25`
          )
            .bind(yearId, like, like, like)
            .all()
        : { results: [] };

    const announcements = await env.DB.prepare(
      `SELECT id, title, created_at as createdAt FROM announcements WHERE academic_year_id = ? AND (title LIKE ? OR body LIKE ?) LIMIT 15`
    )
      .bind(yearId, like, like)
      .all();

    return jsonResponse({
      students: students.results,
      parents: parents.results,
      staff: staff.results,
      ledger: ledger.results,
      announcements: announcements.results,
    });
  }

  // ===================== 3. R2 SECURE FILE UPLOAD / DOWNLOAD =====================
  if (path === '/api/files/upload' && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;

    const formData = await request.formData().catch(() => null);
    const file = formData?.get('file');
    if (!file || !(file instanceof File)) {
      return errorResponse('لم يتم إرفاق ملف صالح', 'Valid file required', 400);
    }

    if (!ALLOWED_UPLOAD_MIMES.has(file.type)) {
      return errorResponse(
        'نوع الملف غير مسموح. الأنواع المسموحة: JPG, PNG, WEBP, PDF, XLSX, DOCX',
        'Unsupported file MIME type',
        400
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return errorResponse('حجم الملف يتجاوز الحد الأقصى (10 ميجابايت)', 'File exceeds 10MB limit', 400);
    }

    const rawCategory = String(formData?.get('category') || 'general').trim();
    const category = ALLOWED_UPLOAD_CATEGORIES.has(rawCategory) ? rawCategory : 'general';

    if (category === 'school_branding' && !hasPermission(user!.role, 'school.manage_settings')) {
      return errorResponse('غير مصرح برفع ملفات الهوية المدرسية', 'Forbidden', 403);
    }
    if (category === 'student_photo' && !hasPermission(user!.role, 'students.manage')) {
      return errorResponse('غير مصرح برفع صور الطلاب', 'Forbidden', 403);
    }

    const rawStudentId = formData?.get('studentId');
    const studentId = rawStudentId && !Number.isNaN(Number(rawStudentId)) ? Number(rawStudentId) : null;
    const visibility = category === 'school_branding' ? 'public_branding' : 'private';

    const safeExt = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'bin';
    const r2Key = `uploads/${category}/${new Date().toISOString().slice(0, 10)}/${generateRandomToken(12)}.${safeExt}`;
    const buffer = await file.arrayBuffer();

    await env.BUCKET.put(r2Key, buffer, { httpMetadata: { contentType: file.type } });
    await env.DB.prepare(
      `INSERT INTO r2_objects_meta (r2_key, original_name, mime_type, size_bytes, category, visibility, student_id, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(r2Key, file.name, file.type, file.size, category, visibility, studentId, user!.id)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'UPLOAD_R2_FILE',
      entityType: 'r2_objects_meta',
      entityId: r2Key,
      newValue: { category, visibility, sizeBytes: file.size, studentId },
    });

    return jsonResponse(
      { key: r2Key, url: `/api/files/${encodeURIComponent(r2Key)}`, name: file.name, visibility, category },
      201
    );
  }

  if (path.startsWith('/api/files/') && method === 'GET') {
    const rawKey = decodeURIComponent(path.slice('/api/files/'.length));
    if (!rawKey.startsWith('uploads/') || rawKey.includes('..')) {
      return errorResponse('مسار ملف غير صالح', 'Invalid file key', 400);
    }

    const meta = await env.DB.prepare(
      `SELECT r2_key as r2Key, original_name as originalName, mime_type as mimeType,
              category, visibility, student_id as studentId, uploaded_by as uploadedBy
       FROM r2_objects_meta WHERE r2_key = ?`
    )
      .bind(rawKey)
      .first<{
        r2Key: string;
        originalName: string;
        mimeType: string;
        category: string;
        visibility: 'private' | 'public_branding';
        studentId: number | null;
        uploadedBy: number | null;
      }>();

    if (meta?.visibility !== 'public_branding') {
      const err = requireAuth(user);
      if (err) return err;

      if (user!.role === 'student' || user!.role === 'parent') {
        const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
        const allowedStudentIds = Array.isArray(authorizedIds) ? authorizedIds : [];
        const fileUrlMatch = `/api/files/${encodeURIComponent(rawKey)}`;

        let allowed = false;
        if (meta?.uploadedBy === user!.id) {
          allowed = true;
        } else if (meta?.studentId && allowedStudentIds.includes(meta.studentId)) {
          allowed = true;
        } else if (meta?.category === 'student_photo') {
          if (allowedStudentIds.length > 0) {
            const stuPhoto = await env.DB.prepare(
              `SELECT id FROM students WHERE photo_url = ? AND id IN (${allowedStudentIds.map(() => '?').join(',')})`
            )
              .bind(fileUrlMatch, ...allowedStudentIds)
              .first();
            if (stuPhoto) allowed = true;
          }
        } else if (meta?.category === 'homework_attachment') {
          if (allowedStudentIds.length > 0) {
            const hwRow = await env.DB.prepare(
              `SELECT h.id FROM homeworks h
               JOIN student_academic_records sar ON sar.section_id = h.section_id AND sar.academic_year_id = h.academic_year_id
               WHERE h.attachment_url = ? AND sar.student_id IN (${allowedStudentIds.map(() => '?').join(',')})
               LIMIT 1`
            )
              .bind(fileUrlMatch, ...allowedStudentIds)
              .first();
            if (hwRow) allowed = true;
          }
        } else if (meta?.category === 'announcement_attachment') {
          const annRow = await env.DB.prepare(
            `SELECT id, target_role as targetRole FROM announcements WHERE attachment_url = ? LIMIT 1`
          )
            .bind(fileUrlMatch)
            .first<{ id: number; targetRole: string | null }>();
          if (annRow && (!annRow.targetRole || annRow.targetRole === 'all' || annRow.targetRole === user!.role)) {
            allowed = true;
          }
        }

        if (!allowed) {
          return errorResponse('غير مصرح بالوصول إلى هذا الملف الخاص', 'Forbidden: private R2 file', 403);
        }
      }
    }

    const obj = await env.BUCKET.get(rawKey);
    if (!obj) return errorResponse('الملف غير موجود', 'File not found', 404);

    return new Response(await obj.arrayBuffer(), {
      headers: {
        'Content-Type': obj.httpMetadata?.contentType || meta?.mimeType || 'application/octet-stream',
        'Cache-Control': meta?.visibility === 'public_branding' ? 'public, max-age=3600' : 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // ===================== 4. EXCEL IMPORT VALIDATE & COMMIT =====================
  if (path === '/api/excel/validate' && method === 'POST') {
    const err = requirePermission(user, 'excel.import_export');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      importType?: 'students' | 'staff' | 'grades';
      academicYearId?: number;
      rows?: Array<Record<string, unknown>>;
    } | null;

    if (!body?.importType || !Array.isArray(body.rows)) {
      return errorResponse('بيانات الاستيراد غير صالحة', 'Invalid import payload', 400);
    }

    const errors: Array<{ row: number; message: string }> = [];
    const validRows: Array<Record<string, unknown>> = [];
    const seenKeys = new Set<string>();

    if (body.importType === 'students') {
      const existingCodes = new Set(
        (await env.DB.prepare(`SELECT school_code FROM students`).all<{ school_code: string }>()).results.map(
          (r) => r.school_code
        )
      );

      body.rows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const fullName = String(r.fullName ?? r['الاسم الكامل'] ?? '').trim();
        const schoolCode = String(r.schoolCode ?? r['الرقم المدرسي'] ?? '').trim();
        const gradeId = Number(r.gradeId ?? r['معرف الصف'] ?? 0);
        const sectionId = Number(r.sectionId ?? r['معرف الشعبة'] ?? 0);
        const stageId = Number(r.stageId ?? r['معرف المرحلة'] ?? 1);

        if (!fullName || !schoolCode || !gradeId || !sectionId) {
          errors.push({ row: rowNum, message: 'حقول مطلوبة ناقصة (الاسم، الرقم المدرسي، الصف، الشعبة)' });
          return;
        }
        if (existingCodes.has(schoolCode) || seenKeys.has(schoolCode)) {
          errors.push({ row: rowNum, message: `تكرار في الرقم المدرسي: ${schoolCode}` });
          return;
        }
        seenKeys.add(schoolCode);
        validRows.push({
          fullName,
          schoolCode,
          gender: String(r.gender ?? r['الجنس'] ?? 'male') === 'female' ? 'female' : 'male',
          phone: String(r.phone ?? r['الهاتف'] ?? '').trim(),
          address: String(r.address ?? r['العنوان'] ?? '').trim(),
          stageId,
          gradeId,
          sectionId,
        });
      });
    } else if (body.importType === 'staff') {
      const existingPhones = new Set(
        (await env.DB.prepare(`SELECT phone FROM staff_profiles`).all<{ phone: string }>()).results.map((r) => r.phone)
      );

      body.rows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const fullName = String(r.fullName ?? r['الاسم'] ?? '').trim();
        const phone = String(r.phone ?? r['رقم الهاتف'] ?? '').trim();
        const jobTitle = String(r.jobTitle ?? r['المسمى الوظيفي'] ?? '').trim();
        const baseSalary = Number(r.baseSalary ?? r['الراتب'] ?? 0);

        if (!fullName || !phone || !jobTitle) {
          errors.push({ row: rowNum, message: 'حقول مطلوبة ناقصة (الاسم، الهاتف، المسمى الوظيفي)' });
          return;
        }
        if (existingPhones.has(phone) || seenKeys.has(phone)) {
          errors.push({ row: rowNum, message: `تكرار في رقم الهاتف: ${phone}` });
          return;
        }
        seenKeys.add(phone);
        validRows.push({
          fullName,
          phone,
          jobTitle,
          staffType: String(r.staffType ?? 'teacher'),
          specialty: String(r.specialty ?? r['التخصص'] ?? '').trim(),
          baseSalary: Number.isNaN(baseSalary) ? 0 : baseSalary,
        });
      });
    }

    return jsonResponse({ totalRows: body.rows.length, validRows, errors });
  }

  if (path === '/api/excel/commit' && method === 'POST') {
    const err = requirePermission(user, 'excel.import_export');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      importType?: 'students' | 'staff';
      academicYearId?: number;
      rows?: Array<Record<string, unknown>>;
    } | null;

    if (!body?.importType || !Array.isArray(body.rows) || body.rows.length === 0) {
      return errorResponse('لا توجد صفوف صالحة للاستيراد', 'No valid rows to import', 400);
    }

    let inserted = 0;
    const yearId = body.academicYearId ?? 1;

    if (body.importType === 'students') {
      for (const r of body.rows) {
        const res = await env.DB.prepare(
          `INSERT INTO students (school_code, full_name, gender, phone, address, status) VALUES (?, ?, ?, ?, ?, 'active')`
        )
          .bind(r.schoolCode, r.fullName, r.gender ?? 'male', r.phone ?? '', r.address ?? '')
          .run();
        await env.DB.prepare(
          `INSERT INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
           VALUES (?, ?, ?, ?, ?, 'enrolled')`
        )
          .bind(res.meta.last_row_id, yearId, r.stageId ?? 1, r.gradeId, r.sectionId)
          .run();
        inserted++;
      }
    } else if (body.importType === 'staff') {
      for (const r of body.rows) {
        await env.DB.prepare(
          `INSERT INTO staff_profiles (full_name, phone, job_title, staff_type, specialty, base_salary, status)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`
        )
          .bind(r.fullName, r.phone, r.jobTitle, r.staffType ?? 'teacher', r.specialty ?? '', r.baseSalary ?? 0)
          .run();
        inserted++;
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'EXCEL_IMPORT_COMMIT',
      entityType: body.importType,
      newValue: { inserted },
    });

    return jsonResponse({ ok: true, inserted });
  }

  // ===================== 5. IMMUTABLE AUDIT LOG (Read-Only, Zero Delete) =====================
  if (path === '/api/audit-logs' && method === 'GET') {
    const err = requirePermission(user, 'audit.view');
    if (err) return err;

    const action = url.searchParams.get('action');
    let sql = `
      SELECT id, user_id as userId, user_name as userName, user_role as userRole,
             action, entity_type as entityType, entity_id as entityId,
             previous_value as previousValue, new_value as newValue, created_at as createdAt
      FROM audit_logs WHERE 1=1
    `;
    const bindings: unknown[] = [];
    if (action) {
      sql += ` AND action LIKE ?`;
      bindings.push(`%${action}%`);
    }
    sql += ` ORDER BY id DESC LIMIT 250`;

    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ logs: rows.results });
  }

  // ===================== 6. BACKUPS & RESTORE (D1 + R2) =====================
  if (path === '/api/backups' && method === 'GET') {
    const err = requirePermission(user, 'backup.manage');
    if (err) return err;

    const rows = await env.DB.prepare(
      `SELECT id, backup_type as backupType, checksum_sha256 as checksumSha256,
              records_count as recordsCount, r2_objects_count as r2ObjectsCount,
              size_bytes as sizeBytes, r2_key as r2Key, is_encrypted as isEncrypted,
              created_by_name as createdByName, created_at as createdAt
       FROM backups ORDER BY id DESC`
    ).all();

    return jsonResponse({ backups: rows.results });
  }

  if (path === '/api/backups/create' && method === 'POST') {
    const err = requirePermission(user, 'backup.manage');
    if (err) return err;

    const snap = await runBackupSnapshot(env, 'manual', user!.fullName);
    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_MANUAL_BACKUP',
      entityType: 'backups',
      entityId: snap.id,
      newValue: snap,
    });

    return jsonResponse({ backup: snap }, 201);
  }

  const backupDownloadMatch = path.match(/^\/api\/backups\/(\d+)\/download$/);
  if (backupDownloadMatch && method === 'GET') {
    const err = requirePermission(user, 'backup.manage');
    if (err) return err;

    const row = await env.DB.prepare(`SELECT r2_key, checksum_sha256 FROM backups WHERE id = ?`)
      .bind(Number(backupDownloadMatch[1]))
      .first<{ r2_key: string; checksum_sha256: string }>();

    if (!row) return errorResponse('النسخة الاحتياطية غير موجودة', 'Backup not found', 404);
    const obj = await env.BUCKET.get(row.r2_key);
    if (!obj) return errorResponse('ملف النسخة الاحتياطية غير موجود في R2', 'Backup file missing in R2', 404);

    const text = await obj.text();
    const verifiedHash = await sha256Hex(text);
    if (verifiedHash !== row.checksum_sha256) {
      return errorResponse('فشل التحقق من سلامة النسخة الاحتياطية (SHA-256 mismatch)', 'Backup integrity check failed', 500);
    }

    let outputText = text;
    try {
      const unwrapped = await unwrapBackupPayload(text, env);
      outputText = JSON.stringify(unwrapped, null, 2);
    } catch (err) {
      if (err instanceof Error && err.message === 'BACKUP_ENCRYPTION_KEY_MISSING') {
        return errorResponse(
          'النسخة مشفرة ومفتاح BACKUP_ENCRYPTION_KEY غير متوفر لفك التشفير',
          'BACKUP_ENCRYPTION_KEY required to decrypt backup',
          400
        );
      }
      throw err;
    }

    return new Response(outputText, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="naseej-backup-${backupDownloadMatch[1]}.json"`,
      },
    });
  }

  if (path === '/api/backups/verify' && method === 'POST') {
    const err = requirePermission(user, 'backup.manage');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as { backupId?: number } | null;
    const row = await env.DB.prepare(`SELECT id, r2_key, checksum_sha256 FROM backups WHERE id = ?`)
      .bind(body?.backupId ?? 0)
      .first<{ id: number; r2_key: string; checksum_sha256: string }>();
    if (!row) return errorResponse('النسخة غير موجودة', 'Backup not found', 404);
    const obj = await env.BUCKET.get(row.r2_key);
    if (!obj) return jsonResponse({ valid: false, reason: 'الملف مفقود من R2' });
    const actualHash = await sha256Hex(await obj.text());
    return jsonResponse({ valid: actualHash === row.checksum_sha256, expected: row.checksum_sha256, actual: actualHash });
  }

  if (path === '/api/backups/restore' && method === 'POST') {
    const err = requirePermission(user, 'backup.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      backupId?: number;
      confirmRestore?: boolean;
    } | null;

    if (!body?.backupId || !body.confirmRestore) {
      return errorResponse('يرجى تأكيد الاستعادة وتحديد رقم النسخة', 'Backup ID and confirmation required', 400);
    }

    const row = await env.DB.prepare(`SELECT r2_key, checksum_sha256 FROM backups WHERE id = ?`)
      .bind(body.backupId)
      .first<{ r2_key: string; checksum_sha256: string }>();
    if (!row) return errorResponse('النسخة الاحتياطية غير موجودة', 'Backup not found', 404);

    const obj = await env.BUCKET.get(row.r2_key);
    if (!obj) return errorResponse('ملف النسخة مفقود من R2', 'Backup file missing in R2', 404);

    const rawText = await obj.text();
    const actualHash = await sha256Hex(rawText);
    if (actualHash !== row.checksum_sha256) {
      return errorResponse('تعذر الاستعادة: تلف في سلامة النسخة الاحتياطية', 'Checksum mismatch', 400);
    }

    let parsed: {
      database: Record<string, Array<Record<string, unknown>>>;
      r2Files?: Array<{ key: string; contentType: string; base64: string }>;
    };
    try {
      parsed = await unwrapBackupPayload(rawText, env);
    } catch (err) {
      if (err instanceof Error && err.message === 'BACKUP_ENCRYPTION_KEY_MISSING') {
        return errorResponse(
          'تعذر فك تشفير النسخة: BACKUP_ENCRYPTION_KEY غير مضبوط',
          'BACKUP_ENCRYPTION_KEY missing',
          400
        );
      }
      throw err;
    }

    // Restore R2 files first
    for (const file of parsed.r2Files ?? []) {
      const bin = atob(file.base64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      await env.BUCKET.put(file.key, arr, { httpMetadata: { contentType: file.contentType } });
    }

    // Restore core tables cleanly while preserving current session & audit trail
    const restoreOrder = [
      'school_config',
      'academic_years',
      'stages',
      'grades',
      'sections',
      'subjects',
      'students',
      'student_academic_records',
      'parent_students',
      'staff_profiles',
      'teacher_assignments',
      'staff_leaves',
      'attendance_records',
      'exam_types',
      'student_grades',
      'homeworks',
      'timetable_slots',
      'exam_schedules',
      'behavior_records',
      'tuition_plans',
      'financial_ledger',
      'salary_records',
      'announcements',
      'r2_objects_meta',
    ];

    for (const tbl of [...restoreOrder].reverse()) {
      await env.DB.prepare(`DELETE FROM ${tbl}`).run();
    }

    for (const tbl of restoreOrder) {
      const rows = parsed.database[tbl] ?? [];
      for (const r of rows) {
        const cols = Object.keys(r);
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => r[c]);
        await env.DB.prepare(`INSERT OR REPLACE INTO ${tbl} (${cols.join(', ')}) VALUES (${placeholders})`)
          .bind(...values)
          .run();
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'RESTORE_BACKUP',
      entityType: 'backups',
      entityId: body.backupId,
    });

    await invalidateSchoolConfigCache(env);

    return jsonResponse({ ok: true });
  }

  return null;
}
