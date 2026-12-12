import { hasAnyPermission } from '../../../shared/permissions';
import { getAuthorizedStudentIdsForUser, requireAuth } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { dispatchPushToUser, isVapidConfigured } from '../lib/webpush';
import { errorResponse, etagJsonResponse, jsonResponse, type RequestContext } from '../types';

export async function handlePwaRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  // ===================== 1. WEB PUSH (VAPID) =====================
  if (path === '/api/push/vapid-public-key' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;
    return jsonResponse({
      configured: isVapidConfigured(env),
      publicKey: env.VAPID_PUBLIC_KEY?.trim() || null,
    });
  }

  if (path === '/api/push/status' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const subs = await env.DB.prepare(
      `SELECT id, user_agent as userAgent, last_error as lastError, created_at as createdAt, updated_at as updatedAt
       FROM push_subscriptions
       WHERE user_id = ? AND is_active = 1
       ORDER BY updated_at DESC`
    )
      .bind(user!.id)
      .all<{ id: number; userAgent: string; lastError: string; createdAt: string; updatedAt: string }>();

    return jsonResponse({
      serverConfigured: isVapidConfigured(env),
      activeDevicesCount: subs.results.length,
      subscriptions: subs.results,
    });
  }

  if (path === '/api/push/subscribe' && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      userAgent?: string;
    } | null;

    const endpoint = body?.endpoint?.trim() ?? '';
    const p256dh = body?.keys?.p256dh?.trim() ?? '';
    const auth = body?.keys?.auth?.trim() ?? '';

    if (!endpoint.startsWith('https://') || endpoint.length > 2048 || !p256dh || !auth) {
      return errorResponse(
        'بيانات اشتراك الإشعارات غير صالحة',
        'Valid HTTPS Web Push endpoint and keys (p256dh, auth) are required',
        400
      );
    }

    const ua = (body?.userAgent || request.headers.get('User-Agent') || '').slice(0, 240);

    await env.DB.prepare(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, is_active, last_error, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, '', datetime('now'))
       ON CONFLICT(endpoint) DO UPDATE SET
         user_id = excluded.user_id,
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         user_agent = excluded.user_agent,
         is_active = 1,
         last_error = '',
         updated_at = datetime('now')`
    )
      .bind(user!.id, endpoint, p256dh, auth, ua)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'SUBSCRIBE_WEB_PUSH',
      entityType: 'push_subscriptions',
      entityId: String(user!.id),
    });

    return jsonResponse({ ok: true }, 201);
  }

  if (path === '/api/push/unsubscribe' && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      endpoint?: string;
      all?: boolean;
    } | null;

    if (body?.all) {
      await env.DB.prepare(
        `UPDATE push_subscriptions SET is_active = 0, updated_at = datetime('now') WHERE user_id = ?`
      )
        .bind(user!.id)
        .run();
    } else if (body?.endpoint?.trim()) {
      await env.DB.prepare(
        `UPDATE push_subscriptions SET is_active = 0, updated_at = datetime('now')
         WHERE user_id = ? AND endpoint = ?`
      )
        .bind(user!.id, body.endpoint.trim())
        .run();
    } else {
      return errorResponse('يرجى تحديد الاشتراك المراد إلغاؤه', 'Endpoint or all=true required', 400);
    }

    return jsonResponse({ ok: true });
  }

  if (path === '/api/push/test' && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;

    if (!isVapidConfigured(env)) {
      return errorResponse(
        'مفاتيح الإشعارات الفورية (VAPID) غير مضبوطة على الخادم بعد.',
        'VAPID keys are not configured on the server',
        503
      );
    }

    const results = await dispatchPushToUser(env, user!.id, {
      title: 'تجربة إشعارات نسيج مدارس',
      body: `مرحباً ${user!.fullName}، الإشعارات الفورية تعمل بنجاح على هذا الجهاز.`,
      category: 'announcements',
      section: 'app_pwa',
      url: '/?section=app_pwa',
      tag: `naseej-test-${Date.now()}`,
      urgency: 'normal',
    });

    if (results.length === 0) {
      return errorResponse(
        'لا يوجد جهاز مشترك بالإشعارات الفورية لهذا الحساب حالياً.',
        'No active push subscription found for this account',
        404
      );
    }

    const sent = results.filter((r) => r.ok).length;
    const deactivated = results.filter((r) => r.deactivated).length;
    return jsonResponse({
      ok: sent > 0,
      sent,
      failed: results.length - sent,
      deactivated,
      results,
    });
  }

  // ===================== 2. ROLE-SCOPED DELTA SYNC (Bandwidth Optimized + ETag 304) =====================
  if (path === '/api/sync/delta' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearIdParam = url.searchParams.get('academicYearId');
    let yearId = yearIdParam ? Number(yearIdParam) : 0;
    if (!yearId) {
      const active = await env.DB.prepare(
        `SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`
      ).first<{ id: number }>();
      yearId = active?.id ?? 1;
    }

    const sinceRaw = url.searchParams.get('since')?.trim() || '';
    const hasSince = /^\d{4}-\d{2}-\d{2}/.test(sinceRaw);
    const sinceSql = hasSince ? sinceRaw.replace('T', ' ').slice(0, 19) : '';

    const serverTimeRow = await env.DB.prepare(`SELECT datetime('now') as now`).first<{ now: string }>();
    const serverTime = serverTimeRow?.now || new Date().toISOString().replace('T', ' ').slice(0, 19);

    const school = await env.DB.prepare(
      `SELECT id, school_name_ar as schoolNameAr, school_name_en as schoolNameEn,
              instance_code as instanceCode, principal_name as principalName,
              phone, email, address, city, logo_url as logoUrl, stamp_url as stampUrl,
              signature_text as signatureText, currency,
              passing_score_default as passingScoreDefault, max_score_default as maxScoreDefault,
              updated_at as updatedAt
       FROM school_config WHERE id = 1`
    ).first();

    const [academicYears, stages, grades, sections, subjects, examTypes] = await Promise.all([
      env.DB.prepare(
        `SELECT id, name, start_date as startDate, end_date as endDate, status, created_at as createdAt
         FROM academic_years ORDER BY id DESC`
      ).all(),
      env.DB.prepare(
        `SELECT id, name_ar as nameAr, name_en as nameEn, code, sort_order as sortOrder, is_active as isActive
         FROM stages ORDER BY sort_order ASC`
      ).all(),
      env.DB.prepare(
        `SELECT g.id, g.stage_id as stageId, s.name_ar as stageNameAr, s.name_en as stageNameEn,
                g.name_ar as nameAr, g.name_en as nameEn, g.sort_order as sortOrder, g.is_active as isActive
         FROM grades g JOIN stages s ON s.id = g.stage_id ORDER BY g.sort_order ASC`
      ).all(),
      env.DB.prepare(
        `SELECT sec.id, sec.grade_id as gradeId, sec.academic_year_id as academicYearId,
                sec.name, sec.room_name as roomName, sec.capacity,
                g.name_ar as gradeNameAr, st.name_ar as stageNameAr
         FROM sections sec
         JOIN grades g ON g.id = sec.grade_id
         JOIN stages st ON st.id = g.stage_id
         WHERE sec.academic_year_id = ?
         ORDER BY g.sort_order ASC, sec.name ASC`
      )
        .bind(yearId)
        .all(),
      env.DB.prepare(
        `SELECT sub.id, sub.grade_id as gradeId, sub.name_ar as nameAr, sub.name_en as nameEn,
                sub.max_score as maxScore, sub.passing_score as passingScore, sub.is_active as isActive,
                g.name_ar as gradeNameAr
         FROM subjects sub JOIN grades g ON g.id = sub.grade_id ORDER BY g.sort_order ASC, sub.id ASC`
      ).all(),
      env.DB.prepare(
        `SELECT id, academic_year_id as academicYearId, stage_id as stageId,
                name_ar as nameAr, name_en as nameEn, category,
                weight_percent as weightPercent, max_score as maxScore, is_published as isPublished
         FROM exam_types WHERE academic_year_id = ? ORDER BY id ASC`
      )
        .bind(yearId)
        .all(),
    ]);

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    const isRestrictedStudentOrParent = user!.role === 'student' || user!.role === 'parent';

    // Students (scoped by role)
    let students: unknown[] = [];
    if (!Array.isArray(authorizedIds) || authorizedIds.length > 0) {
      let stuSql = `
        SELECT s.id, s.user_id as userId, s.school_code as schoolCode, s.full_name as fullName,
               s.gender, s.birth_date as birthDate, s.phone, s.address, s.photo_url as photoUrl,
               s.blood_group as bloodGroup, s.health_status as healthStatus, s.allergies,
               s.emergency_contact_name as emergencyContactName, s.emergency_contact_phone as emergencyContactPhone,
               s.status, sar.academic_year_id as academicYearId, sar.stage_id as stageId,
               sar.grade_id as gradeId, sar.section_id as sectionId,
               g.name_ar as gradeNameAr, sec.name as sectionName, st.name_ar as stageNameAr
        FROM students s
        JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
        JOIN grades g ON g.id = sar.grade_id
        JOIN sections sec ON sec.id = sar.section_id
        JOIN stages st ON st.id = sar.stage_id
        WHERE 1=1
      `;
      const stuBind: unknown[] = [yearId];
      if (Array.isArray(authorizedIds)) {
        stuSql += ` AND s.id IN (${authorizedIds.map(() => '?').join(',')})`;
        stuBind.push(...authorizedIds);
      }
      stuSql += ` ORDER BY g.sort_order ASC, s.full_name ASC LIMIT 500`;
      students = (await env.DB.prepare(stuSql).bind(...stuBind).all()).results;
    }

    // Timetables
    let timetables: unknown[] = [];
    if (!Array.isArray(authorizedIds) || authorizedIds.length > 0) {
      let ttSql = `
        SELECT tt.id, tt.academic_year_id as academicYearId, tt.section_id as sectionId,
               tt.subject_id as subjectId, tt.teacher_user_id as teacherUserId,
               tt.day_of_week as dayOfWeek, tt.period_number as periodNumber,
               tt.start_time as startTime, tt.end_time as endTime, tt.room_name as roomName,
               sec.name as sectionName, g.name_ar as gradeNameAr,
               sub.name_ar as subjectNameAr, u.full_name as teacherName
        FROM timetable_slots tt
        JOIN sections sec ON sec.id = tt.section_id
        JOIN grades g ON g.id = sec.grade_id
        JOIN subjects sub ON sub.id = tt.subject_id
        JOIN users u ON u.id = tt.teacher_user_id
        WHERE tt.academic_year_id = ?
      `;
      const ttBind: unknown[] = [yearId];
      if (user!.role === 'teacher') {
        ttSql += ` AND tt.teacher_user_id = ?`;
        ttBind.push(user!.id);
      } else if (Array.isArray(authorizedIds)) {
        ttSql += ` AND tt.section_id IN (
          SELECT section_id FROM student_academic_records
          WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => '?').join(',')})
        )`;
        ttBind.push(yearId, ...authorizedIds);
      }
      ttSql += ` ORDER BY tt.day_of_week ASC, tt.period_number ASC`;
      timetables = (await env.DB.prepare(ttSql).bind(...ttBind).all()).results;
    }

    // Exam Schedules (only published for students/parents)
    const examSchedules = (
      await env.DB.prepare(
        `SELECT es.id, es.academic_year_id as academicYearId, es.stage_id as stageId,
                es.grade_id as gradeId, es.section_id as sectionId, es.subject_id as subjectId,
                es.exam_type_id as examTypeId, es.exam_date as examDate,
                es.start_time as startTime, es.end_time as endTime, es.is_published as isPublished,
                g.name_ar as gradeNameAr, sec.name as sectionName,
                sub.name_ar as subjectNameAr, et.name_ar as examNameAr
         FROM exam_schedules es
         JOIN grades g ON g.id = es.grade_id
         LEFT JOIN sections sec ON sec.id = es.section_id
         JOIN subjects sub ON sub.id = es.subject_id
         JOIN exam_types et ON et.id = es.exam_type_id
         WHERE es.academic_year_id = ? ${isRestrictedStudentOrParent ? 'AND es.is_published = 1' : ''}
         ORDER BY es.exam_date ASC, es.start_time ASC`
      )
        .bind(yearId)
        .all()
    ).results;

    // Grades (CRITICAL: students & parents only see approved grades; accountant sees none)
    let studentGrades: unknown[] = [];
    if (user!.role !== 'accountant' && (!Array.isArray(authorizedIds) || authorizedIds.length > 0)) {
      let grSql = `
        SELECT sg.id, sg.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
               sg.academic_year_id as academicYearId, sg.subject_id as subjectId, sub.name_ar as subjectNameAr,
               sg.exam_type_id as examTypeId, et.name_ar as examNameAr,
               sg.score, sg.max_score as maxScore, sg.passing_score as passingScore,
               sg.is_approved as isApproved, sg.approved_by as approvedBy,
               sg.recorded_by as recordedBy, sg.notes, sg.updated_at as updatedAt
        FROM student_grades sg
        JOIN students s ON s.id = sg.student_id
        JOIN subjects sub ON sub.id = sg.subject_id
        JOIN exam_types et ON et.id = sg.exam_type_id
        WHERE sg.academic_year_id = ?
      `;
      const grBind: unknown[] = [yearId];
      if (isRestrictedStudentOrParent) {
        grSql += ` AND sg.is_approved = 1`;
      }
      if (Array.isArray(authorizedIds)) {
        grSql += ` AND sg.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
        grBind.push(...authorizedIds);
      }
      if (sinceSql) {
        grSql += ` AND sg.updated_at >= ?`;
        grBind.push(sinceSql);
      }
      grSql += ` ORDER BY sg.updated_at DESC LIMIT 800`;
      studentGrades = (await env.DB.prepare(grSql).bind(...grBind).all()).results;
    }

    // Homeworks (scoped for student/parent)
    let homeworks: unknown[] = [];
    if (user!.role !== 'accountant' && (!Array.isArray(authorizedIds) || authorizedIds.length > 0)) {
      let hwSql = `
        SELECT h.id, h.academic_year_id as academicYearId, h.section_id as sectionId,
               h.subject_id as subjectId, h.teacher_id as teacherId, h.title, h.details,
               h.due_date as dueDate, h.attachment_url as attachmentUrl, h.attachment_name as attachmentName,
               sec.name as sectionName, g.name_ar as gradeNameAr, sub.name_ar as subjectNameAr,
               u.full_name as teacherName, h.created_at as createdAt
        FROM homeworks h
        JOIN sections sec ON sec.id = h.section_id
        JOIN grades g ON g.id = sec.grade_id
        JOIN subjects sub ON sub.id = h.subject_id
        JOIN users u ON u.id = h.teacher_id
        WHERE h.academic_year_id = ?
      `;
      const hwBind: unknown[] = [yearId];
      if (Array.isArray(authorizedIds)) {
        hwSql += ` AND h.section_id IN (
          SELECT section_id FROM student_academic_records
          WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => '?').join(',')})
        )`;
        hwBind.push(yearId, ...authorizedIds);
      }
      if (sinceSql) {
        hwSql += ` AND h.created_at >= ?`;
        hwBind.push(sinceSql);
      }
      hwSql += ` ORDER BY h.id DESC LIMIT 300`;
      homeworks = (await env.DB.prepare(hwSql).bind(...hwBind).all()).results;
    }

    // Attendance (scoped, delta-filtered, bounded)
    let attendance: unknown[] = [];
    if (user!.role !== 'accountant' && (!Array.isArray(authorizedIds) || authorizedIds.length > 0)) {
      let attSql = `
        SELECT ar.id, ar.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
               ar.academic_year_id as academicYearId, ar.section_id as sectionId,
               ar.subject_id as subjectId, ar.period_number as periodNumber,
               ar.attendance_date as attendanceDate, ar.status, ar.notes,
               ar.recorded_by as recordedBy, ar.updated_at as updatedAt
        FROM attendance_records ar
        JOIN students s ON s.id = ar.student_id
        WHERE ar.academic_year_id = ?
      `;
      const attBind: unknown[] = [yearId];
      if (Array.isArray(authorizedIds)) {
        attSql += ` AND ar.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
        attBind.push(...authorizedIds);
      }
      if (sinceSql) {
        attSql += ` AND ar.updated_at >= ?`;
        attBind.push(sinceSql);
      }
      attSql += ` ORDER BY ar.attendance_date DESC, ar.id DESC LIMIT 500`;
      attendance = (await env.DB.prepare(attSql).bind(...attBind).all()).results;
    }

    // Finance (only roles with finance permission, strictly filtered for parent!)
    let tuitionPlans: unknown[] = [];
    let financialLedger: unknown[] = [];
    if (hasAnyPermission(user!.role, ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children'])) {
      if (!Array.isArray(authorizedIds) || authorizedIds.length > 0) {
        let tpSql = `
          SELECT tp.id, tp.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
                 tp.academic_year_id as academicYearId, tp.total_amount as totalAmount,
                 tp.discount_amount as discountAmount, tp.discount_reason as discountReason,
                 (tp.total_amount - tp.discount_amount) as netAmount,
                 COALESCE((
                   SELECT SUM(fl.amount) FROM financial_ledger fl
                   WHERE fl.student_id = tp.student_id AND fl.academic_year_id = tp.academic_year_id
                     AND fl.entry_type = 'tuition_payment' AND fl.status = 'approved'
                 ), 0) as paidAmount,
                 tp.notes
          FROM tuition_plans tp
          JOIN students s ON s.id = tp.student_id
          WHERE tp.academic_year_id = ?
        `;
        const tpBind: unknown[] = [yearId];
        if (Array.isArray(authorizedIds)) {
          tpSql += ` AND tp.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
          tpBind.push(...authorizedIds);
        }
        tpSql += ` ORDER BY s.full_name ASC LIMIT 500`;
        const tpRows = await env.DB.prepare(tpSql)
          .bind(...tpBind)
          .all<{ netAmount: number; paidAmount: number } & Record<string, unknown>>();
        tuitionPlans = tpRows.results.map((r) => ({
          ...r,
          remainingAmount: Math.max(0, Number(r.netAmount) - Number(r.paidAmount)),
        }));

        let flSql = `
          SELECT fl.id, fl.academic_year_id as academicYearId, fl.entry_type as entryType,
                 fl.direction, fl.category, fl.amount, fl.student_id as studentId,
                 s.full_name as studentName, fl.beneficiary, fl.receipt_number as receiptNumber,
                 fl.description, fl.entry_date as entryDate, fl.status, fl.created_at as createdAt
          FROM financial_ledger fl
          LEFT JOIN students s ON s.id = fl.student_id
          WHERE fl.academic_year_id = ?
        `;
        const flBind: unknown[] = [yearId];
        if (Array.isArray(authorizedIds)) {
          flSql += ` AND fl.student_id IN (${authorizedIds.map(() => '?').join(',')}) AND fl.entry_type = 'tuition_payment'`;
          flBind.push(...authorizedIds);
        }
        if (sinceSql) {
          flSql += ` AND fl.created_at >= ?`;
          flBind.push(sinceSql);
        }
        flSql += ` ORDER BY fl.id DESC LIMIT 400`;
        financialLedger = (await env.DB.prepare(flSql).bind(...flBind).all()).results;
      }
    }

    // Announcements (role & student scope filtered)
    let annSql = `
      SELECT a.id, a.academic_year_id as academicYearId, a.title, a.body,
             a.target_role as targetRole, a.target_stage_id as targetStageId,
             a.target_grade_id as targetGradeId, a.target_section_id as targetSectionId,
             a.attachment_url as attachmentUrl, a.attachment_name as attachmentName,
             a.created_by as createdBy, u.full_name as createdByName, a.created_at as createdAt
      FROM announcements a JOIN users u ON u.id = a.created_by
      WHERE a.academic_year_id = ?
    `;
    const annBind: unknown[] = [yearId];
    if (sinceSql) {
      annSql += ` AND a.created_at >= ?`;
      annBind.push(sinceSql);
    }
    annSql += ` ORDER BY a.id DESC LIMIT 150`;
    const rawAnns = (
      await env.DB.prepare(annSql).bind(...annBind).all<{
        id: number;
        targetRole: string | null;
        targetStageId: number | null;
        targetGradeId: number | null;
        targetSectionId: number | null;
      }>()
    ).results;

    let announcements: unknown[] = rawAnns;
    if (user!.role !== 'principal' && user!.role !== 'vice_admin') {
      let studentScopes: Array<{ stageId: number; gradeId: number; sectionId: number }> = [];
      if (Array.isArray(authorizedIds) && authorizedIds.length > 0) {
        studentScopes = (
          await env.DB.prepare(
            `SELECT stage_id as stageId, grade_id as gradeId, section_id as sectionId
             FROM student_academic_records
             WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => '?').join(',')})`
          )
            .bind(yearId, ...authorizedIds)
            .all<{ stageId: number; gradeId: number; sectionId: number }>()
        ).results;
      }
      announcements = rawAnns.filter((a) => {
        if (a.targetRole && a.targetRole !== 'all' && a.targetRole !== user!.role) return false;
        if (!a.targetStageId && !a.targetGradeId && !a.targetSectionId) return true;
        return studentScopes.some(
          (s) =>
            (!a.targetStageId || a.targetStageId === s.stageId) &&
            (!a.targetGradeId || a.targetGradeId === s.gradeId) &&
            (!a.targetSectionId || a.targetSectionId === s.sectionId)
        );
      });
    }

    // Admin Messages (user-scoped)
    const isAdminSender =
      user!.role === 'principal' || user!.role === 'vice_admin' || user!.role === 'accountant';
    let msgSql = isAdminSender
      ? `SELECT m.id, m.sender_id as senderId, su.full_name as senderName,
                m.recipient_user_id as recipientUserId, ru.full_name as recipientName,
                m.subject, m.body, m.is_read as isRead, m.created_at as createdAt
         FROM admin_messages m
         JOIN users su ON su.id = m.sender_id
         JOIN users ru ON ru.id = m.recipient_user_id
         WHERE (m.sender_id = ? OR m.recipient_user_id = ?)`
      : `SELECT m.id, m.sender_id as senderId, su.full_name as senderName,
                m.recipient_user_id as recipientUserId, ru.full_name as recipientName,
                m.subject, m.body, m.is_read as isRead, m.created_at as createdAt
         FROM admin_messages m
         JOIN users su ON su.id = m.sender_id
         JOIN users ru ON ru.id = m.recipient_user_id
         WHERE m.recipient_user_id = ?`;
    const msgBind: unknown[] = isAdminSender ? [user!.id, user!.id] : [user!.id];
    if (sinceSql) {
      msgSql += ` AND m.created_at >= ?`;
      msgBind.push(sinceSql);
    }
    msgSql += ` ORDER BY m.id DESC LIMIT 150`;
    const adminMessages = (await env.DB.prepare(msgSql).bind(...msgBind).all()).results;

    // Notifications (strictly user-scoped)
    let notifSql = `
      SELECT id, user_id as userId, category, title, body, related_type as relatedType,
             related_id as relatedId, is_read as isRead, created_at as createdAt
      FROM notifications WHERE user_id = ?
    `;
    const notifBind: unknown[] = [user!.id];
    if (sinceSql) {
      notifSql += ` AND created_at >= ?`;
      notifBind.push(sinceSql);
    }
    notifSql += ` ORDER BY id DESC LIMIT 100`;
    const notifications = (await env.DB.prepare(notifSql).bind(...notifBind).all()).results;

    const payload = {
      mode: sinceSql ? 'delta' : 'full',
      since: sinceSql || null,
      serverTime,
      academicYearId: yearId,
      userRole: user!.role,
      school,
      academicYears: academicYears.results,
      stages: stages.results,
      grades: grades.results,
      sections: sections.results,
      subjects: subjects.results,
      examTypes: examTypes.results,
      students,
      timetables,
      examSchedules,
      studentGrades,
      homeworks,
      attendance,
      tuitionPlans,
      financialLedger,
      announcements,
      adminMessages,
      notifications,
    };

    return etagJsonResponse(request, payload);
  }

  return null;
}
