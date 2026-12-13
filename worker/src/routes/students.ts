import { hasAnyPermission } from '../../../shared/permissions';
import { getAuthorizedStudentIdsForUser, requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { hashPassword } from '../lib/crypto';
import { errorResponse, etagJsonResponse, jsonResponse, type RequestContext } from '../types';

export async function handleStudentRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/students' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearIdParam = url.searchParams.get('academicYearId');
    let yearId = yearIdParam ? Number(yearIdParam) : 0;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first<{ id: number }>();
      yearId = active?.id ?? 1;
    }

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ students: [] });
    }

    const sectionId = url.searchParams.get('sectionId');
    const gradeId = url.searchParams.get('gradeId');
    const search = url.searchParams.get('q')?.trim() ?? '';

    let sql = `
      SELECT s.id, s.user_id as userId, s.school_code as schoolCode, s.full_name as fullName,
             s.gender, s.birth_date as birthDate, s.phone, s.address, s.photo_url as photoUrl,
             s.blood_group as bloodGroup, s.health_status as healthStatus, s.allergies,
             s.emergency_contact_name as emergencyContactName, s.emergency_contact_phone as emergencyContactPhone,
             s.status, sar.academic_year_id as academicYearId, sar.stage_id as stageId,
             sar.grade_id as gradeId, sar.section_id as sectionId,
             g.name_ar as gradeNameAr, sec.name as sectionName, st.name_ar as stageNameAr,
             GROUP_CONCAT(pu.full_name, '، ') as parentNames,
             GROUP_CONCAT(pu.phone, '، ') as parentPhones
      FROM students s
      JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
      JOIN grades g ON g.id = sar.grade_id
      JOIN sections sec ON sec.id = sar.section_id
      JOIN stages st ON st.id = sar.stage_id
      LEFT JOIN parent_students ps ON ps.student_id = s.id
      LEFT JOIN users pu ON pu.id = ps.parent_user_id
      WHERE 1=1
    `;
    const bindings: unknown[] = [yearId];

    if (Array.isArray(authorizedIds)) {
      sql += ` AND s.id IN (${authorizedIds.map(() => '?').join(',')})`;
      bindings.push(...authorizedIds);
    }
    if (sectionId) {
      sql += ` AND sar.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    if (gradeId) {
      sql += ` AND sar.grade_id = ?`;
      bindings.push(Number(gradeId));
    }
    if (search) {
      sql += ` AND (s.full_name LIKE ? OR s.school_code LIKE ? OR s.phone LIKE ?)`;
      const like = `%${search}%`;
      bindings.push(like, like, like);
    }

    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 0), 0), 500);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
    sql += ` GROUP BY s.id ORDER BY g.sort_order ASC, s.full_name ASC`;
    if (limit > 0) {
      sql += ` LIMIT ? OFFSET ?`;
      bindings.push(limit, offset);
    }
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return etagJsonResponse(request, { students: rows.results });
  }

  const studentDetailMatch = path.match(/^\/api\/students\/(\d+)$/);
  if (studentDetailMatch && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const studentId = Number(studentDetailMatch[1]);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && !authorizedIds.includes(studentId)) {
      return errorResponse('غير مصرح بعرض ملف هذا الطالب', 'Forbidden', 403);
    }

    const student = await env.DB.prepare(
      `SELECT s.id, s.user_id as userId, s.school_code as schoolCode, s.full_name as fullName,
              s.gender, s.birth_date as birthDate, s.phone, s.address, s.photo_url as photoUrl,
              s.blood_group as bloodGroup, s.health_status as healthStatus, s.allergies,
              s.emergency_contact_name as emergencyContactName, s.emergency_contact_phone as emergencyContactPhone,
              s.status, s.created_at as createdAt
       FROM students s WHERE s.id = ?`
    )
      .bind(studentId)
      .first();

    if (!student) return errorResponse('الطالب غير موجود', 'Student not found', 404);

    const history = await env.DB.prepare(
      `SELECT sar.id, sar.academic_year_id as academicYearId, ay.name as academicYearName,
              st.name_ar as stageNameAr, g.name_ar as gradeNameAr, sec.name as sectionName,
              sar.enrollment_status as enrollmentStatus, sar.final_average as finalAverage, sar.notes
       FROM student_academic_records sar
       JOIN academic_years ay ON ay.id = sar.academic_year_id
       JOIN stages st ON st.id = sar.stage_id
       JOIN grades g ON g.id = sar.grade_id
       JOIN sections sec ON sec.id = sar.section_id
       WHERE sar.student_id = ?
       ORDER BY ay.id DESC`
    )
      .bind(studentId)
      .all();

    const parents = await env.DB.prepare(
      `SELECT u.id as parentId, u.full_name as parentName, u.phone as parentPhone, ps.relationship
       FROM parent_students ps JOIN users u ON u.id = ps.parent_user_id
       WHERE ps.student_id = ?`
    )
      .bind(studentId)
      .all();

    return jsonResponse({ student, academicHistory: history.results, parents: parents.results });
  }

  const overviewMatch = path.match(/^\/api\/students\/(\d+)\/overview$/);
  if (overviewMatch && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const studentId = Number(overviewMatch[1]);
    const yearIdParam = Number(url.searchParams.get('academicYearId') || 0);
    let yearId = yearIdParam;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first<{ id: number }>();
      yearId = active?.id ?? 1;
    }

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && !authorizedIds.includes(studentId)) {
      return errorResponse('غير مصرح بعرض ملف هذا الطالب', 'Forbidden', 403);
    }

    const student = await env.DB.prepare(
      `SELECT s.id, s.user_id as userId, s.school_code as schoolCode, s.full_name as fullName,
              s.gender, s.birth_date as birthDate, s.phone, s.address, s.photo_url as photoUrl,
              s.blood_group as bloodGroup, s.health_status as healthStatus, s.allergies,
              s.emergency_contact_name as emergencyContactName, s.emergency_contact_phone as emergencyContactPhone,
              s.status, s.created_at as createdAt,
              sar.academic_year_id as academicYearId, sar.stage_id as stageId, sar.grade_id as gradeId, sar.section_id as sectionId,
              g.name_ar as gradeNameAr, sec.name as sectionName, st.name_ar as stageNameAr
       FROM students s
       LEFT JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
       LEFT JOIN grades g ON g.id = sar.grade_id
       LEFT JOIN sections sec ON sec.id = sar.section_id
       LEFT JOIN stages st ON st.id = sar.stage_id
       WHERE s.id = ?`
    )
      .bind(yearId, studentId)
      .first();

    if (!student) return errorResponse('الطالب غير موجود', 'Student not found', 404);

    const [history, parents, attSummary, recentAttendance, behaviorRecords] = await Promise.all([
      env.DB.prepare(
        `SELECT sar.id, sar.academic_year_id as academicYearId, ay.name as academicYearName,
                st.name_ar as stageNameAr, g.name_ar as gradeNameAr, sec.name as sectionName,
                sar.enrollment_status as enrollmentStatus, sar.final_average as finalAverage, sar.notes
         FROM student_academic_records sar
         JOIN academic_years ay ON ay.id = sar.academic_year_id
         JOIN stages st ON st.id = sar.stage_id
         JOIN grades g ON g.id = sar.grade_id
         JOIN sections sec ON sec.id = sar.section_id
         WHERE sar.student_id = ?
         ORDER BY ay.id DESC`
      )
        .bind(studentId)
        .all(),
      env.DB.prepare(
        `SELECT u.id as parentId, u.full_name as parentName, u.phone as parentPhone, ps.relationship
         FROM parent_students ps JOIN users u ON u.id = ps.parent_user_id
         WHERE ps.student_id = ?`
      )
        .bind(studentId)
        .all(),
      env.DB.prepare(
        `SELECT
          SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as presentCount,
          SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absentCount,
          SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as lateCount,
          COUNT(*) as totalCount
         FROM attendance_records WHERE student_id = ? AND academic_year_id = ?`
      )
        .bind(studentId, yearId)
        .first<{ presentCount: number; absentCount: number; lateCount: number; totalCount: number }>(),
      env.DB.prepare(
        `SELECT id, attendance_date as attendanceDate, status, notes
         FROM attendance_records WHERE student_id = ? AND academic_year_id = ?
         ORDER BY attendance_date DESC LIMIT 20`
      )
        .bind(studentId, yearId)
        .all(),
      env.DB.prepare(
        `SELECT br.id, br.record_type as recordType, br.title, br.description, br.action_taken as actionTaken,
                br.incident_date as incidentDate, u.full_name as recordedByName
         FROM behavior_records br
         JOIN users u ON u.id = br.recorded_by
         WHERE br.student_id = ? AND br.academic_year_id = ?
         ORDER BY br.incident_date DESC, br.id DESC LIMIT 20`
      )
        .bind(studentId, yearId)
        .all(),
    ]);

    let finance: {
      canView: boolean;
      tuitionPlan: unknown | null;
      payments: unknown[];
    } = { canView: false, tuitionPlan: null, payments: [] };

    if (hasAnyPermission(user!.role, ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children'])) {
      const tp = await env.DB.prepare(
        `SELECT tp.id, tp.total_amount as totalAmount, tp.discount_amount as discountAmount,
                tp.discount_reason as discountReason, (tp.total_amount - tp.discount_amount) as netAmount,
                COALESCE((
                  SELECT SUM(fl.amount) FROM financial_ledger fl
                  WHERE fl.student_id = tp.student_id AND fl.academic_year_id = tp.academic_year_id
                    AND fl.entry_type = 'tuition_payment' AND fl.status = 'approved'
                ), 0) as paidAmount,
                tp.notes
         FROM tuition_plans tp WHERE tp.student_id = ? AND tp.academic_year_id = ?`
      )
        .bind(studentId, yearId)
        .first<{ netAmount: number; paidAmount: number; [k: string]: unknown }>();

      const payments = await env.DB.prepare(
        `SELECT id, amount, receipt_number as receiptNumber, entry_date as entryDate, description, status
         FROM financial_ledger
         WHERE student_id = ? AND academic_year_id = ? AND entry_type = 'tuition_payment'
         ORDER BY entry_date DESC, id DESC LIMIT 20`
      )
        .bind(studentId, yearId)
        .all();

      finance = {
        canView: true,
        tuitionPlan: tp ? { ...tp, remainingAmount: Math.max(0, tp.netAmount - tp.paidAmount) } : null,
        payments: payments.results,
      };
    }

    return jsonResponse({
      student,
      academicHistory: history.results,
      parents: parents.results,
      attendance: {
        summary: {
          present: attSummary?.presentCount ?? 0,
          absent: attSummary?.absentCount ?? 0,
          late: attSummary?.lateCount ?? 0,
          total: attSummary?.totalCount ?? 0,
        },
        recent: recentAttendance.results,
      },
      behaviorRecords: behaviorRecords.results,
      finance,
    });
  }

  if (path === '/api/students' && method === 'POST') {
    const err = requirePermission(user, 'students.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      fullName?: string;
      schoolCode?: string;
      gender?: 'male' | 'female';
      birthDate?: string;
      phone?: string;
      address?: string;
      photoUrl?: string;
      bloodGroup?: string;
      healthStatus?: string;
      allergies?: string;
      emergencyContactName?: string;
      emergencyContactPhone?: string;
      academicYearId?: number;
      stageId?: number;
      gradeId?: number;
      sectionId?: number;
      createStudentAccount?: boolean;
      studentPassword?: string;
      parentPhone?: string;
      parentName?: string;
      parentPassword?: string;
      relationship?: string;
    } | null;

    if (!body?.fullName?.trim() || !body?.gradeId || !body?.sectionId || !body?.stageId) {
      return errorResponse('الاسم والمرحلة والصف والشعبة مطلوبة', 'Student name, stage, grade, and section required', 400);
    }

    let yearId = body.academicYearId ?? 0;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first<{ id: number }>();
      yearId = active?.id ?? 1;
    }

    const schoolCode =
      body.schoolCode?.trim() ||
      `ALM-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const dupCode = await env.DB.prepare(`SELECT id FROM students WHERE school_code = ?`).bind(schoolCode).first();
    if (dupCode) {
      return errorResponse('الرقم المدرسي مستخدم لطالب آخر', 'School code already exists', 409);
    }

    let studentUserId: number | null = null;
    if (body.createStudentAccount && body.phone?.trim() && body.studentPassword && body.studentPassword.length >= 6) {
      const existingUser = await env.DB.prepare(`SELECT id FROM users WHERE phone = ?`).bind(body.phone.trim()).first();
      if (existingUser) {
        return errorResponse('رقم هاتف الطالب مسجل لحساب آخر', 'Student phone already has an account', 409);
      }
      const pHash = await hashPassword(body.studentPassword);
      const uRes = await env.DB.prepare(
        `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
         VALUES (?, ?, 'student', ?, 1, 1)`
      )
        .bind(body.phone.trim(), body.fullName.trim(), pHash)
        .run();
      studentUserId = uRes.meta.last_row_id;
    }

    const sRes = await env.DB.prepare(
      `INSERT INTO students (
        user_id, school_code, full_name, gender, birth_date, phone, address, photo_url,
        blood_group, health_status, allergies, emergency_contact_name, emergency_contact_phone, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    )
      .bind(
        studentUserId,
        schoolCode,
        body.fullName.trim(),
        body.gender ?? 'male',
        body.birthDate ?? '',
        body.phone?.trim() ?? '',
        body.address?.trim() ?? '',
        body.photoUrl ?? null,
        body.bloodGroup?.trim() ?? '',
        body.healthStatus?.trim() || 'سليم',
        body.allergies?.trim() || 'لا يوجد',
        body.emergencyContactName?.trim() ?? '',
        body.emergencyContactPhone?.trim() ?? ''
      )
      .run();

    const studentId = sRes.meta.last_row_id;

    await env.DB.prepare(
      `INSERT INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
       VALUES (?, ?, ?, ?, ?, 'enrolled')`
    )
      .bind(studentId, yearId, body.stageId, body.gradeId, body.sectionId)
      .run();

    // Link or create single parent account (supports multiple children on one parent phone!)
    if (body.parentPhone?.trim()) {
      const pPhone = body.parentPhone.trim();
      let parentUser = await env.DB.prepare(`SELECT id, role FROM users WHERE phone = ?`)
        .bind(pPhone)
        .first<{ id: number; role: string }>();

      if (!parentUser && body.parentName?.trim() && body.parentPassword && body.parentPassword.length >= 6) {
        const pHash = await hashPassword(body.parentPassword);
        const puRes = await env.DB.prepare(
          `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
           VALUES (?, ?, 'parent', ?, 1, 1)`
        )
          .bind(pPhone, body.parentName.trim(), pHash)
          .run();
        parentUser = { id: puRes.meta.last_row_id, role: 'parent' };
      }

      if (parentUser && parentUser.role === 'parent') {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, ?)`
        )
          .bind(parentUser.id, studentId, body.relationship?.trim() || 'ولي الأمر')
          .run();
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_STUDENT',
      entityType: 'students',
      entityId: studentId,
      newValue: { schoolCode, fullName: body.fullName, gradeId: body.gradeId, sectionId: body.sectionId },
    });

    return jsonResponse({ id: studentId, schoolCode }, 201);
  }

  if (studentDetailMatch && method === 'PUT') {
    const err = requirePermission(user, 'students.manage');
    if (err) return err;

    const studentId = Number(studentDetailMatch[1]);
    const prev = await env.DB.prepare(`SELECT * FROM students WHERE id = ?`).bind(studentId).first();
    if (!prev) return errorResponse('الطالب غير موجود', 'Student not found', 404);

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return errorResponse('بيانات غير صالحة', 'Invalid payload', 400);

    await env.DB.prepare(
      `UPDATE students SET
        full_name = COALESCE(?, full_name),
        gender = COALESCE(?, gender),
        birth_date = COALESCE(?, birth_date),
        phone = COALESCE(?, phone),
        address = COALESCE(?, address),
        photo_url = COALESCE(?, photo_url),
        blood_group = COALESCE(?, blood_group),
        health_status = COALESCE(?, health_status),
        allergies = COALESCE(?, allergies),
        emergency_contact_name = COALESCE(?, emergency_contact_name),
        emergency_contact_phone = COALESCE(?, emergency_contact_phone),
        status = COALESCE(?, status)
       WHERE id = ?`
    )
      .bind(
        body.fullName ?? null,
        body.gender ?? null,
        body.birthDate ?? null,
        body.phone ?? null,
        body.address ?? null,
        body.photoUrl ?? null,
        body.bloodGroup ?? null,
        body.healthStatus ?? null,
        body.allergies ?? null,
        body.emergencyContactName ?? null,
        body.emergencyContactPhone ?? null,
        body.status ?? null,
        studentId
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'UPDATE_STUDENT',
      entityType: 'students',
      entityId: studentId,
      previousValue: prev,
      newValue: body,
    });

    return jsonResponse({ ok: true });
  }

  const transferMatch = path.match(/^\/api\/students\/(\d+)\/transfer$/);
  if (transferMatch && method === 'POST') {
    const err = requirePermission(user, 'students.manage');
    if (err) return err;

    const studentId = Number(transferMatch[1]);
    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      stageId?: number;
      gradeId?: number;
      sectionId?: number;
      status?: 'active' | 'transferred' | 'graduated' | 'suspended';
      notes?: string;
    } | null;

    if (!body?.academicYearId || !body?.stageId || !body?.gradeId || !body?.sectionId) {
      return errorResponse('بيانات النقل غير مكتملة', 'Transfer target required', 400);
    }

    const prev = await env.DB.prepare(
      `SELECT stage_id, grade_id, section_id FROM student_academic_records WHERE student_id = ? AND academic_year_id = ?`
    )
      .bind(studentId, body.academicYearId)
      .first();

    await env.DB.prepare(
      `UPDATE student_academic_records
       SET stage_id = ?, grade_id = ?, section_id = ?, notes = COALESCE(?, notes)
       WHERE student_id = ? AND academic_year_id = ?`
    )
      .bind(body.stageId, body.gradeId, body.sectionId, body.notes ?? null, studentId, body.academicYearId)
      .run();

    if (body.status) {
      await env.DB.prepare(`UPDATE students SET status = ? WHERE id = ?`).bind(body.status, studentId).run();
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'TRANSFER_STUDENT',
      entityType: 'student_academic_records',
      entityId: studentId,
      previousValue: prev,
      newValue: body,
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/parents' && method === 'GET') {
    const err = requirePermission(user, 'parents.manage');
    if (err) return err;

    const parents = await env.DB.prepare(
      `SELECT u.id, u.full_name as fullName, u.phone, u.is_active as isActive, u.created_at as createdAt
       FROM users u WHERE u.role = 'parent' ORDER BY u.id DESC`
    ).all();

    const links = await env.DB.prepare(
      `SELECT ps.parent_user_id as parentId, pu.full_name as parentName, pu.phone as parentPhone,
              ps.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
              ps.relationship, g.name_ar as gradeNameAr, sec.name as sectionName
       FROM parent_students ps
       JOIN users pu ON pu.id = ps.parent_user_id
       JOIN students s ON s.id = ps.student_id
       LEFT JOIN student_academic_records sar ON sar.student_id = s.id
       LEFT JOIN academic_years ay ON ay.id = sar.academic_year_id AND ay.status = 'active'
       LEFT JOIN grades g ON g.id = sar.grade_id
       LEFT JOIN sections sec ON sec.id = sar.section_id
       GROUP BY ps.parent_user_id, ps.student_id`
    ).all();

    return jsonResponse({ parents: parents.results, links: links.results });
  }

  if (path === '/api/parents/link' && method === 'POST') {
    const err = requirePermission(user, 'parents.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      parentUserId?: number;
      studentId?: number;
      relationship?: string;
    } | null;

    if (!body?.parentUserId || !body?.studentId) {
      return errorResponse('يرجى تحديد ولي الأمر والطالب', 'Parent and student required', 400);
    }

    await env.DB.prepare(
      `INSERT OR IGNORE INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, ?)`
    )
      .bind(body.parentUserId, body.studentId, body.relationship?.trim() || 'ولي الأمر')
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'LINK_PARENT_STUDENT',
      entityType: 'parent_students',
      entityId: `${body.parentUserId}-${body.studentId}`,
      newValue: body,
    });

    return jsonResponse({ ok: true }, 201);
  }

  if (path === '/api/parents/link' && method === 'DELETE') {
    const err = requirePermission(user, 'parents.manage');
    if (err) return err;

    const parentId = Number(url.searchParams.get('parentUserId'));
    const studentId = Number(url.searchParams.get('studentId'));
    await env.DB.prepare(`DELETE FROM parent_students WHERE parent_user_id = ? AND student_id = ?`)
      .bind(parentId, studentId)
      .run();

    return jsonResponse({ ok: true });
  }

  return null;
}
