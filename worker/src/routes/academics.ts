import { evaluateStudentSummary, evaluateSubjectScore } from '../../../shared/grading';
import { getAuthorizedStudentIdsForUser, requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { createNotification, notifyStudentAndParents } from '../lib/notifications';
import { errorResponse, etagJsonResponse, jsonResponse, type RequestContext } from '../types';

export async function handleAcademicRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  // ===================== 1. ATTENDANCE =====================
  if (path === '/api/attendance' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const sectionId = url.searchParams.get('sectionId');
    const date = url.searchParams.get('date');
    const month = url.searchParams.get('month'); // YYYY-MM
    const studentIdParam = url.searchParams.get('studentId');
    const yearId = Number(url.searchParams.get('academicYearId') || 1);

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ records: [] });
    }

    let sql = `
      SELECT ar.id, ar.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             ar.academic_year_id as academicYearId, ar.section_id as sectionId,
             ar.subject_id as subjectId, ar.period_number as periodNumber,
             ar.attendance_date as attendanceDate, ar.status, ar.notes,
             ar.recorded_by as recordedBy, u.full_name as recordedByName, ar.updated_at as updatedAt
      FROM attendance_records ar
      JOIN students s ON s.id = ar.student_id
      JOIN users u ON u.id = ar.recorded_by
      WHERE ar.academic_year_id = ?
    `;
    const bindings: unknown[] = [yearId];

    if (Array.isArray(authorizedIds)) {
      sql += ` AND ar.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
      bindings.push(...authorizedIds);
    }
    if (sectionId) {
      sql += ` AND ar.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    if (studentIdParam) {
      sql += ` AND ar.student_id = ?`;
      bindings.push(Number(studentIdParam));
    }
    if (date) {
      sql += ` AND ar.attendance_date = ?`;
      bindings.push(date);
    } else if (month) {
      sql += ` AND ar.attendance_date LIKE ?`;
      bindings.push(`${month}%`);
    }

    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 0), 0), 500);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
    sql += ` ORDER BY ar.attendance_date DESC, s.full_name ASC`;
    if (limit > 0) {
      sql += ` LIMIT ? OFFSET ?`;
      bindings.push(limit, offset);
    }
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return etagJsonResponse(request, { records: rows.results });
  }

  if (path === '/api/attendance/bulk' && method === 'POST') {
    const err = requirePermission(user, 'attendance.mark');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      sectionId?: number;
      subjectId?: number | null;
      periodNumber?: number;
      attendanceDate?: string;
      entries?: Array<{ studentId: number; status: 'present' | 'absent' | 'late'; notes?: string }>;
    } | null;

    if (!body?.academicYearId || !body?.sectionId || !body?.attendanceDate || !Array.isArray(body.entries)) {
      return errorResponse('بيانات الحضور غير مكتملة', 'Attendance payload incomplete', 400);
    }

    const period = body.periodNumber ?? 0;

    for (const item of body.entries) {
      const existing = await env.DB.prepare(
        `SELECT id, status, recorded_by FROM attendance_records
         WHERE student_id = ? AND attendance_date = ? AND section_id = ? AND period_number = ?`
      )
        .bind(item.studentId, body.attendanceDate, body.sectionId, period)
        .first<{ id: number; status: string; recorded_by: number }>();

      if (existing) {
        // Teacher can edit only what they recorded unless user has attendance.edit_any
        if (existing.recorded_by !== user!.id && user!.role === 'teacher') {
          return errorResponse(
            'لا يمكن للمدرس تعديل سجل حضور مسجل من موظف آخر دون صلاحية إدارية',
            'Teachers cannot edit attendance recorded by another staff member',
            403
          );
        }

        if (existing.status !== item.status) {
          await env.DB.prepare(
            `UPDATE attendance_records SET status = ?, notes = ?, subject_id = ?, recorded_by = ?, updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(item.status, item.notes ?? '', body.subjectId ?? null, user!.id, existing.id)
            .run();

          await env.DB.prepare(
            `INSERT INTO attendance_logs (attendance_id, previous_status, new_status, changed_by, reason)
             VALUES (?, ?, ?, ?, ?)`
          )
            .bind(existing.id, existing.status, item.status, user!.id, item.notes ?? 'تعديل الحضور')
            .run();
        }
      } else {
        const ins = await env.DB.prepare(
          `INSERT INTO attendance_records (student_id, academic_year_id, section_id, subject_id, period_number, attendance_date, status, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            item.studentId,
            body.academicYearId,
            body.sectionId,
            body.subjectId ?? null,
            period,
            body.attendanceDate,
            item.status,
            item.notes ?? '',
            user!.id
          )
          .run();

        await env.DB.prepare(
          `INSERT INTO attendance_logs (attendance_id, previous_status, new_status, changed_by, reason)
           VALUES (?, NULL, ?, ?, 'تسجيل أولي')`
        )
          .bind(ins.meta.last_row_id, item.status, user!.id)
          .run();
      }

      if (item.status === 'absent' || item.status === 'late') {
        const studentRow = await env.DB.prepare(`SELECT full_name FROM students WHERE id = ?`)
          .bind(item.studentId)
          .first<{ full_name: string }>();
        const label = item.status === 'absent' ? 'غياب' : 'تأخير';
        await notifyStudentAndParents(
          env,
          item.studentId,
          'attendance',
          `إشعار ${label}: ${studentRow?.full_name ?? ''}`,
          `تم تسجيل حالة (${label}) للطالب بتاريخ ${body.attendanceDate}.`,
          'attendance',
          item.studentId,
          ctx.execCtx
        );
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'RECORD_ATTENDANCE_BULK',
      entityType: 'attendance_records',
      entityId: `${body.sectionId}:${body.attendanceDate}`,
      newValue: { count: body.entries.length, date: body.attendanceDate },
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/attendance/logs' && method === 'GET') {
    const err = requirePermission(user, 'attendance.view_reports');
    if (err) return err;

    const rows = await env.DB.prepare(
      `SELECT al.id, al.attendance_id as attendanceId, s.full_name as studentName,
              ar.attendance_date as attendanceDate, al.previous_status as previousStatus,
              al.new_status as newStatus, u.full_name as changedByName, al.reason, al.changed_at as changedAt
       FROM attendance_logs al
       JOIN attendance_records ar ON ar.id = al.attendance_id
       JOIN students s ON s.id = ar.student_id
       JOIN users u ON u.id = al.changed_by
       ORDER BY al.id DESC LIMIT 200`
    ).all();

    return jsonResponse({ logs: rows.results });
  }

  // ===================== 2. EXAMS & GRADES =====================
  if (path === '/api/exam-types' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const rows = await env.DB.prepare(
      `SELECT id, academic_year_id as academicYearId, stage_id as stageId,
              name_ar as nameAr, name_en as nameEn, category,
              weight_percent as weightPercent, max_score as maxScore, is_published as isPublished
       FROM exam_types WHERE academic_year_id = ? ORDER BY id ASC`
    )
      .bind(yearId)
      .all();
    return jsonResponse({ examTypes: rows.results });
  }

  if (path === '/api/exam-types' && method === 'POST') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      stageId?: number | null;
      nameAr?: string;
      nameEn?: string;
      category?: 'monthly' | 'midyear' | 'final' | 'custom';
      weightPercent?: number;
      maxScore?: number;
    } | null;

    if (!body?.academicYearId || !body?.nameAr?.trim() || !body?.category) {
      return errorResponse('بيانات الامتحان غير مكتملة', 'Exam type fields required', 400);
    }

    const res = await env.DB.prepare(
      `INSERT INTO exam_types (academic_year_id, stage_id, name_ar, name_en, category, weight_percent, max_score)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.academicYearId,
        body.stageId ?? null,
        body.nameAr.trim(),
        body.nameEn?.trim() || body.nameAr.trim(),
        body.category,
        body.weightPercent ?? 25,
        body.maxScore ?? 100
      )
      .run();

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  const examTypeUpdateMatch = path.match(/^\/api\/exam-types\/(\d+)$/);
  if (examTypeUpdateMatch && method === 'PUT') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const id = Number(examTypeUpdateMatch[1]);
    const body = (await request.json().catch(() => null)) as {
      weightPercent?: number;
      maxScore?: number;
      nameAr?: string;
    } | null;
    await env.DB.prepare(
      `UPDATE exam_types SET
        weight_percent = COALESCE(?, weight_percent),
        max_score = COALESCE(?, max_score),
        name_ar = COALESCE(?, name_ar)
       WHERE id = ?`
    )
      .bind(body?.weightPercent ?? null, body?.maxScore ?? null, body?.nameAr ?? null, id)
      .run();
    return jsonResponse({ ok: true });
  }

  if (path === '/api/grades-sheet' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const sectionId = url.searchParams.get('sectionId');
    const subjectId = url.searchParams.get('subjectId');
    const examTypeId = url.searchParams.get('examTypeId');
    const studentId = url.searchParams.get('studentId');

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ grades: [] });
    }

    let sql = `
      SELECT sg.id, sg.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             sg.academic_year_id as academicYearId, sg.subject_id as subjectId, sub.name_ar as subjectNameAr,
             sg.exam_type_id as examTypeId, et.name_ar as examNameAr,
             sg.score, sg.max_score as maxScore, sg.passing_score as passingScore,
             sg.is_approved as isApproved, sg.approved_by as approvedBy,
             sg.recorded_by as recordedBy, sg.notes, sg.updated_at as updatedAt
      FROM student_grades sg
      JOIN students s ON s.id = sg.student_id
      JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = sg.academic_year_id
      JOIN subjects sub ON sub.id = sg.subject_id
      JOIN exam_types et ON et.id = sg.exam_type_id
      WHERE sg.academic_year_id = ?
    `;
    const bindings: unknown[] = [yearId];

    // CRITICAL REQUIREMENT: Students and parents ONLY see approved grades!
    if (user!.role === 'student' || user!.role === 'parent') {
      sql += ` AND sg.is_approved = 1`;
    }

    if (Array.isArray(authorizedIds)) {
      sql += ` AND sg.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
      bindings.push(...authorizedIds);
    }
    if (sectionId) {
      sql += ` AND sar.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    if (subjectId) {
      sql += ` AND sg.subject_id = ?`;
      bindings.push(Number(subjectId));
    }
    if (examTypeId) {
      sql += ` AND sg.exam_type_id = ?`;
      bindings.push(Number(examTypeId));
    }
    if (studentId) {
      sql += ` AND sg.student_id = ?`;
      bindings.push(Number(studentId));
    }

    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 0), 0), 500);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
    sql += ` ORDER BY s.full_name ASC, sg.subject_id ASC, sg.exam_type_id ASC`;
    if (limit > 0) {
      sql += ` LIMIT ? OFFSET ?`;
      bindings.push(limit, offset);
    }
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return etagJsonResponse(request, { grades: rows.results });
  }

  if (path === '/api/grades-sheet/bulk' && method === 'POST') {
    const err = requirePermission(user, 'grades.enter');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      subjectId?: number;
      examTypeId?: number;
      entries?: Array<{ studentId: number; score: number; notes?: string }>;
    } | null;

    if (!body?.academicYearId || !body?.subjectId || !body?.examTypeId || !Array.isArray(body.entries)) {
      return errorResponse('بيانات الدرجات غير مكتملة', 'Grades payload incomplete', 400);
    }

    const subject = await env.DB.prepare(`SELECT max_score, passing_score FROM subjects WHERE id = ?`)
      .bind(body.subjectId)
      .first<{ max_score: number; passing_score: number }>();
    const examType = await env.DB.prepare(`SELECT max_score FROM exam_types WHERE id = ?`)
      .bind(body.examTypeId)
      .first<{ max_score: number }>();

    const maxScore = examType?.max_score ?? subject?.max_score ?? 100;
    const passingScore = Math.round(((subject?.passing_score ?? 50) / (subject?.max_score ?? 100)) * maxScore * 100) / 100;

    for (const item of body.entries) {
      const score = Number(item.score);
      if (Number.isNaN(score) || score < 0 || score > maxScore) {
        return errorResponse(
          `الدرجة يجب أن تكون بين 0 و ${maxScore}`,
          `Score must be between 0 and ${maxScore}`,
          400
        );
      }

      const existing = await env.DB.prepare(
        `SELECT id, is_approved FROM student_grades
         WHERE student_id = ? AND academic_year_id = ? AND subject_id = ? AND exam_type_id = ?`
      )
        .bind(item.studentId, body.academicYearId, body.subjectId, body.examTypeId)
        .first<{ id: number; is_approved: number }>();

      if (existing) {
        if (existing.is_approved && user!.role === 'teacher') {
          return errorResponse(
            'لا يمكن للمدرس تعديل درجة معتمدة من الإدارة',
            'Teachers cannot modify approved grades',
            403
          );
        }
        await env.DB.prepare(
          `UPDATE student_grades SET score = ?, max_score = ?, passing_score = ?, notes = ?, recorded_by = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(score, maxScore, passingScore, item.notes ?? '', user!.id, existing.id)
          .run();
      } else {
        await env.DB.prepare(
          `INSERT INTO student_grades (student_id, academic_year_id, subject_id, exam_type_id, score, max_score, passing_score, is_approved, recorded_by, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        )
          .bind(
            item.studentId,
            body.academicYearId,
            body.subjectId,
            body.examTypeId,
            score,
            maxScore,
            passingScore,
            user!.id,
            item.notes ?? ''
          )
          .run();
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'SAVE_GRADES_BULK',
      entityType: 'student_grades',
      entityId: `${body.subjectId}:${body.examTypeId}`,
      newValue: { count: body.entries.length },
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/grades-sheet/approve' && method === 'POST') {
    const err = requirePermission(user, 'grades.approve');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      sectionId?: number;
      examTypeId?: number;
      approve?: boolean;
    } | null;

    if (!body?.academicYearId) {
      return errorResponse('السنة الدراسية مطلوبة', 'Academic year required', 400);
    }

    const approveFlag = body.approve !== false ? 1 : 0;

    let sql = `UPDATE student_grades SET is_approved = ?, approved_by = ?, updated_at = datetime('now')
               WHERE academic_year_id = ?`;
    const bindings: unknown[] = [approveFlag, approveFlag ? user!.id : null, body.academicYearId];

    if (body.examTypeId) {
      sql += ` AND exam_type_id = ?`;
      bindings.push(body.examTypeId);
    }
    if (body.sectionId) {
      sql += ` AND student_id IN (SELECT student_id FROM student_academic_records WHERE academic_year_id = ? AND section_id = ?)`;
      bindings.push(body.academicYearId, body.sectionId);
    }

    await env.DB.prepare(sql).bind(...bindings).run();

    if (approveFlag === 1) {
      let stuSql = `SELECT DISTINCT student_id FROM student_academic_records WHERE academic_year_id = ?`;
      const stuBind: unknown[] = [body.academicYearId];
      if (body.sectionId) {
        stuSql += ` AND section_id = ?`;
        stuBind.push(body.sectionId);
      }
      const students = await env.DB.prepare(stuSql).bind(...stuBind).all<{ student_id: number }>();
      for (const s of students.results) {
        await notifyStudentAndParents(
          env,
          s.student_id,
          'grades',
          'إعلان واعتماد النتائج الدراسية',
          'تم اعتماد درجات الامتحانات من قبل إدارة المدرسة ويمكنكم الاطلاع عليها الآن.',
          'grades',
          s.student_id,
          ctx.execCtx
        );
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: approveFlag ? 'APPROVE_GRADES' : 'UNAPPROVE_GRADES',
      entityType: 'student_grades',
      entityId: String(body.sectionId ?? 'all'),
      newValue: body,
    });

    return jsonResponse({ ok: true });
  }

  const transcriptMatch = path.match(/^\/api\/student-transcript\/(\d+)$/);
  if (transcriptMatch && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const studentId = Number(transcriptMatch[1]);
    const yearId = Number(url.searchParams.get('academicYearId') || 1);

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && !authorizedIds.includes(studentId)) {
      return errorResponse('غير مصرح بعرض كشف درجات هذا الطالب', 'Forbidden', 403);
    }

    const record = await env.DB.prepare(
      `SELECT s.id, s.school_code as schoolCode, s.full_name as fullName,
              ay.name as academicYearName, st.name_ar as stageNameAr,
              g.id as gradeId, g.name_ar as gradeNameAr, sec.name as sectionName
       FROM students s
       JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
       JOIN academic_years ay ON ay.id = sar.academic_year_id
       JOIN stages st ON st.id = sar.stage_id
       JOIN grades g ON g.id = sar.grade_id
       JOIN sections sec ON sec.id = sar.section_id
       WHERE s.id = ?`
    )
      .bind(yearId, studentId)
      .first<{
        id: number;
        schoolCode: string;
        fullName: string;
        academicYearName: string;
        stageNameAr: string;
        gradeId: number;
        gradeNameAr: string;
        sectionName: string;
      }>();

    if (!record) return errorResponse('السجل الدراسي للطالب غير موجود', 'Student record not found', 404);

    const subjects = await env.DB.prepare(
      `SELECT id, name_ar as nameAr, name_en as nameEn, max_score as maxScore, passing_score as passingScore
       FROM subjects WHERE grade_id = ? AND is_active = 1 ORDER BY id ASC`
    )
      .bind(record.gradeId)
      .all<{ id: number; nameAr: string; nameEn: string; maxScore: number; passingScore: number }>();

    const onlyApproved = user!.role === 'student' || user!.role === 'parent';
    const rawGrades = await env.DB.prepare(
      `SELECT sg.subject_id as subjectId, sg.exam_type_id as examTypeId, et.name_ar as examNameAr,
              et.weight_percent as weightPercent, sg.score, sg.max_score as maxScore, sg.is_approved as isApproved
       FROM student_grades sg
       JOIN exam_types et ON et.id = sg.exam_type_id
       WHERE sg.student_id = ? AND sg.academic_year_id = ? ${onlyApproved ? 'AND sg.is_approved = 1' : ''}`
    )
      .bind(studentId, yearId)
      .all<{
        subjectId: number;
        examTypeId: number;
        examNameAr: string;
        weightPercent: number;
        score: number;
        maxScore: number;
        isApproved: number;
      }>();

    const subjectRows = subjects.results.map((sub) => {
      const comps = rawGrades.results.filter((g) => g.subjectId === sub.id);
      const evalResult = evaluateSubjectScore(
        comps.map((c) => ({ score: c.score, maxScore: c.maxScore, weightPercent: c.weightPercent })),
        sub.maxScore,
        sub.passingScore
      );
      return {
        subjectId: sub.id,
        subjectNameAr: sub.nameAr,
        subjectNameEn: sub.nameEn,
        maxScore: sub.maxScore,
        passingScore: sub.passingScore,
        exams: comps,
        ...evalResult,
      };
    });

    const summary = evaluateStudentSummary(
      subjectRows.map((r) => ({ weightedScore: r.weightedScore, percentage: r.percentage, passed: r.passed })),
      subjectRows.map((r) => r.maxScore)
    );

    return jsonResponse({ student: record, subjects: subjectRows, summary });
  }

  // ===================== 3. HOMEWORK (Read-only for Students/Parents) =====================
  if (path === '/api/homeworks' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const sectionId = url.searchParams.get('sectionId');

    let sql = `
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
    const bindings: unknown[] = [yearId];

    if (user!.role === 'student' || user!.role === 'parent') {
      const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
      if (!Array.isArray(authorizedIds) || authorizedIds.length === 0) {
        return jsonResponse({ homeworks: [] });
      }
      sql += ` AND h.section_id IN (
        SELECT section_id FROM student_academic_records
        WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => '?').join(',')})
      )`;
      bindings.push(yearId, ...authorizedIds);
    } else if (sectionId) {
      sql += ` AND h.section_id = ?`;
      bindings.push(Number(sectionId));
    }

    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 0), 0), 300);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
    sql += ` ORDER BY h.id DESC`;
    if (limit > 0) {
      sql += ` LIMIT ? OFFSET ?`;
      bindings.push(limit, offset);
    }
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return etagJsonResponse(request, { homeworks: rows.results });
  }

  if (path === '/api/homeworks' && method === 'POST') {
    const err = requirePermission(user, 'homework.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      sectionId?: number;
      subjectId?: number;
      title?: string;
      details?: string;
      dueDate?: string;
      attachmentUrl?: string | null;
      attachmentName?: string | null;
    } | null;

    if (!body?.academicYearId || !body?.sectionId || !body?.subjectId || !body?.title?.trim() || !body?.dueDate) {
      return errorResponse('بيانات الواجب غير مكتملة', 'Homework fields required', 400);
    }

    const res = await env.DB.prepare(
      `INSERT INTO homeworks (academic_year_id, section_id, subject_id, teacher_id, title, details, due_date, attachment_url, attachment_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.academicYearId,
        body.sectionId,
        body.subjectId,
        user!.id,
        body.title.trim(),
        body.details?.trim() ?? '',
        body.dueDate,
        body.attachmentUrl ?? null,
        body.attachmentName ?? null
      )
      .run();

    // Notify all students & parents in that section
    const stuRows = await env.DB.prepare(
      `SELECT student_id FROM student_academic_records WHERE academic_year_id = ? AND section_id = ?`
    )
      .bind(body.academicYearId, body.sectionId)
      .all<{ student_id: number }>();

    for (const s of stuRows.results) {
      await notifyStudentAndParents(
        env,
        s.student_id,
        'homework',
        `واجب مدرسي جديد: ${body.title.trim()}`,
        `موعد التسليم: ${body.dueDate}`,
        'homework',
        res.meta.last_row_id,
        ctx.execCtx
      );
    }

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  // ===================== 4. TIMETABLES (With Conflict Prevention) =====================
  if (path === '/api/timetables' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const sectionId = url.searchParams.get('sectionId');

    let sql = `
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
    const bindings: unknown[] = [yearId];

    if (user!.role === 'teacher') {
      sql += ` AND tt.teacher_user_id = ?`;
      bindings.push(user!.id);
    } else if (user!.role === 'student' || user!.role === 'parent') {
      const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
      if (!Array.isArray(authorizedIds) || authorizedIds.length === 0) {
        return jsonResponse({ slots: [] });
      }
      sql += ` AND tt.section_id IN (
        SELECT section_id FROM student_academic_records
        WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => '?').join(',')})
      )`;
      bindings.push(yearId, ...authorizedIds);
    } else if (sectionId) {
      sql += ` AND tt.section_id = ?`;
      bindings.push(Number(sectionId));
    }

    sql += ` ORDER BY tt.day_of_week ASC, tt.period_number ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return etagJsonResponse(request, { slots: rows.results });
  }

  if (path === '/api/timetables' && method === 'POST') {
    const err = requirePermission(user, 'schedules.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      sectionId?: number;
      subjectId?: number;
      teacherUserId?: number;
      dayOfWeek?: number;
      periodNumber?: number;
      startTime?: string;
      endTime?: string;
      roomName?: string;
    } | null;

    if (
      !body?.academicYearId ||
      !body?.sectionId ||
      !body?.subjectId ||
      !body?.teacherUserId ||
      body.dayOfWeek === undefined ||
      !body.periodNumber ||
      !body.startTime ||
      !body.endTime
    ) {
      return errorResponse('بيانات الحصة غير مكتملة', 'Timetable slot fields required', 400);
    }

    // Conflict Check 1: Section already has a class in that day/period
    const secConflict = await env.DB.prepare(
      `SELECT id FROM timetable_slots WHERE academic_year_id = ? AND section_id = ? AND day_of_week = ? AND period_number = ?`
    )
      .bind(body.academicYearId, body.sectionId, body.dayOfWeek, body.periodNumber)
      .first();
    if (secConflict) {
      return errorResponse(
        'تعارض في الجدول: هذه الشعبة لديها حصة مسجلة بالفعل في هذا اليوم وهذه الحصة',
        'Section already has a class in this day/period',
        409
      );
    }

    // Conflict Check 2: Teacher already teaching another section at the same day/period
    const teacherConflict = await env.DB.prepare(
      `SELECT sec.name as sectionName, g.name_ar as gradeNameAr
       FROM timetable_slots tt
       JOIN sections sec ON sec.id = tt.section_id
       JOIN grades g ON g.id = sec.grade_id
       WHERE tt.academic_year_id = ? AND tt.teacher_user_id = ? AND tt.day_of_week = ? AND tt.period_number = ?`
    )
      .bind(body.academicYearId, body.teacherUserId, body.dayOfWeek, body.periodNumber)
      .first<{ sectionName: string; gradeNameAr: string }>();
    if (teacherConflict) {
      return errorResponse(
        `تعارض للمدرس: المدرس مكلف بحصة أخرى في (${teacherConflict.gradeNameAr} - ${teacherConflict.sectionName}) بنفس التوقيت`,
        'Teacher double-booking conflict',
        409
      );
    }

    // Conflict Check 3: Room double-booking if roomName is specified
    if (body.roomName?.trim()) {
      const roomConflict = await env.DB.prepare(
        `SELECT id FROM timetable_slots WHERE academic_year_id = ? AND room_name = ? AND day_of_week = ? AND period_number = ?`
      )
        .bind(body.academicYearId, body.roomName.trim(), body.dayOfWeek, body.periodNumber)
        .first();
      if (roomConflict) {
        return errorResponse(
          `تعارض في القاعة: القاعة (${body.roomName.trim()}) محجوزة لحصة أخرى في نفس التوقيت`,
          'Room double-booking conflict',
          409
        );
      }
    }

    const res = await env.DB.prepare(
      `INSERT INTO timetable_slots (academic_year_id, section_id, subject_id, teacher_user_id, day_of_week, period_number, start_time, end_time, room_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.academicYearId,
        body.sectionId,
        body.subjectId,
        body.teacherUserId,
        body.dayOfWeek,
        body.periodNumber,
        body.startTime,
        body.endTime,
        body.roomName?.trim() ?? ''
      )
      .run();

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  const ttDelMatch = path.match(/^\/api\/timetables\/(\d+)$/);
  if (ttDelMatch && method === 'DELETE') {
    const err = requirePermission(user, 'schedules.manage');
    if (err) return err;
    await env.DB.prepare(`DELETE FROM timetable_slots WHERE id = ?`).bind(Number(ttDelMatch[1])).run();
    return jsonResponse({ ok: true });
  }

  // ===================== 5. EXAM SCHEDULES =====================
  if (path === '/api/exam-schedules' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const onlyPublished = user!.role === 'student' || user!.role === 'parent';

    const rows = await env.DB.prepare(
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
       WHERE es.academic_year_id = ? ${onlyPublished ? 'AND es.is_published = 1' : ''}
       ORDER BY es.exam_date ASC, es.start_time ASC`
    )
      .bind(yearId)
      .all();

    return jsonResponse({ schedules: rows.results });
  }

  if (path === '/api/exam-schedules' && method === 'POST') {
    const err = requirePermission(user, 'schedules.manage');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      stageId?: number;
      gradeId?: number;
      sectionId?: number | null;
      subjectId?: number;
      examTypeId?: number;
      examDate?: string;
      startTime?: string;
      endTime?: string;
    } | null;

    if (!body?.academicYearId || !body?.stageId || !body?.gradeId || !body?.subjectId || !body?.examTypeId || !body?.examDate) {
      return errorResponse('بيانات جدول الامتحان غير مكتملة', 'Exam schedule fields required', 400);
    }

    const res = await env.DB.prepare(
      `INSERT INTO exam_schedules (academic_year_id, stage_id, grade_id, section_id, subject_id, exam_type_id, exam_date, start_time, end_time, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    )
      .bind(
        body.academicYearId,
        body.stageId,
        body.gradeId,
        body.sectionId ?? null,
        body.subjectId,
        body.examTypeId,
        body.examDate,
        body.startTime ?? '08:30',
        body.endTime ?? '10:30'
      )
      .run();

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  if (path === '/api/exam-schedules/publish' && method === 'POST') {
    const err = requirePermission(user, 'schedules.manage');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as { academicYearId?: number; gradeId?: number } | null;
    if (!body?.academicYearId) return errorResponse('السنة الدراسية مطلوبة', 'Academic year required', 400);

    let sql = `UPDATE exam_schedules SET is_published = 1 WHERE academic_year_id = ?`;
    const bind: unknown[] = [body.academicYearId];
    if (body.gradeId) {
      sql += ` AND grade_id = ?`;
      bind.push(body.gradeId);
    }
    await env.DB.prepare(sql).bind(...bind).run();

    let stuSql = `SELECT DISTINCT student_id FROM student_academic_records WHERE academic_year_id = ?`;
    const stuBind: unknown[] = [body.academicYearId];
    if (body.gradeId) {
      stuSql += ` AND grade_id = ?`;
      stuBind.push(body.gradeId);
    }
    const students = await env.DB.prepare(stuSql).bind(...stuBind).all<{ student_id: number }>();
    for (const s of students.results) {
      await notifyStudentAndParents(
        env,
        s.student_id,
        'exams',
        'نشر جدول الامتحانات الرسمي',
        'تم اعتماد ونشر جدول الامتحانات، يرجى مراجعة المواعيد في التطبيق.',
        'exam_schedules',
        body.gradeId ?? body.academicYearId,
        ctx.execCtx
      );
    }
    return jsonResponse({ ok: true });
  }

  // ===================== 6. BEHAVIOR & DISCIPLINE (No Points System) =====================
  if (path === '/api/behavior' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ records: [] });
    }

    let sql = `
      SELECT b.id, b.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             b.academic_year_id as academicYearId, b.record_type as recordType,
             b.title, b.description, b.action_taken as actionTaken,
             b.incident_date as incidentDate, b.notify_parent as notifyParent,
             b.recorded_by as recordedBy, u.full_name as recordedByName, b.created_at as createdAt
      FROM behavior_records b
      JOIN students s ON s.id = b.student_id
      JOIN users u ON u.id = b.recorded_by
      WHERE b.academic_year_id = ?
    `;
    const bindings: unknown[] = [yearId];

    if (Array.isArray(authorizedIds)) {
      sql += ` AND b.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
      bindings.push(...authorizedIds);
      if (user!.role === 'parent') {
        sql += ` AND b.notify_parent = 1`;
      }
    }

    sql += ` ORDER BY b.id DESC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ records: rows.results });
  }

  if (path === '/api/behavior' && method === 'POST') {
    const err = requirePermission(user, 'behavior.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      studentId?: number;
      academicYearId?: number;
      recordType?: 'violation' | 'warning' | 'admin_note';
      title?: string;
      description?: string;
      actionTaken?: string;
      incidentDate?: string;
      notifyParent?: boolean;
    } | null;

    if (!body?.studentId || !body?.academicYearId || !body?.title?.trim()) {
      return errorResponse('بيانات السلوك غير مكتملة', 'Behavior record fields required', 400);
    }

    const notify = body.notifyParent ? 1 : 0;
    const res = await env.DB.prepare(
      `INSERT INTO behavior_records (student_id, academic_year_id, record_type, title, description, action_taken, incident_date, notify_parent, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.studentId,
        body.academicYearId,
        body.recordType ?? 'admin_note',
        body.title.trim(),
        body.description?.trim() ?? '',
        body.actionTaken?.trim() ?? '',
        body.incidentDate || new Date().toISOString().slice(0, 10),
        notify,
        user!.id
      )
      .run();

    if (notify) {
      const parents = await env.DB.prepare(`SELECT parent_user_id FROM parent_students WHERE student_id = ?`)
        .bind(body.studentId)
        .all<{ parent_user_id: number }>();
      for (const p of parents.results) {
        await createNotification(env, {
          userId: p.parent_user_id,
          category: 'behavior',
          title: `ملاحظة سلوكية / إدارية: ${body.title.trim()}`,
          body: body.actionTaken?.trim() || body.description?.trim() || '',
          relatedType: 'behavior',
          relatedId: res.meta.last_row_id,
          execCtx: ctx.execCtx,
        });
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'RECORD_BEHAVIOR',
      entityType: 'behavior_records',
      entityId: res.meta.last_row_id,
      newValue: body,
    });

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  return null;
}
