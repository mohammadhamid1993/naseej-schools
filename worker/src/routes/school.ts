import { requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { invalidateSchoolConfigCache } from '../lib/kv';
import { errorResponse, jsonResponse, type RequestContext } from '../types';

export async function handleSchoolRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/school' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const school = await env.DB.prepare(
      `SELECT id, school_name_ar as schoolNameAr, school_name_en as schoolNameEn,
              instance_code as instanceCode, principal_name as principalName,
              phone, email, address, city, logo_url as logoUrl, stamp_url as stampUrl,
              signature_text as signatureText, currency,
              passing_score_default as passingScoreDefault, max_score_default as maxScoreDefault,
              updated_at as updatedAt
       FROM school_config WHERE id = 1`
    ).first();

    return jsonResponse({ school });
  }

  if (path === '/api/school' && method === 'PUT') {
    const err = requirePermission(user, 'school.manage_settings');
    if (err) return err;

    const prev = await env.DB.prepare(`SELECT * FROM school_config WHERE id = 1`).first();
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return errorResponse('بيانات غير صالحة', 'Invalid payload', 400);

    await env.DB.prepare(
      `UPDATE school_config SET
        school_name_ar = COALESCE(?, school_name_ar),
        school_name_en = COALESCE(?, school_name_en),
        principal_name = COALESCE(?, principal_name),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        logo_url = COALESCE(?, logo_url),
        stamp_url = COALESCE(?, stamp_url),
        signature_text = COALESCE(?, signature_text),
        passing_score_default = COALESCE(?, passing_score_default),
        max_score_default = COALESCE(?, max_score_default),
        updated_at = datetime('now')
       WHERE id = 1`
    )
      .bind(
        body.schoolNameAr ?? null,
        body.schoolNameEn ?? null,
        body.principalName ?? null,
        body.phone ?? null,
        body.email ?? null,
        body.address ?? null,
        body.city ?? null,
        body.logoUrl ?? null,
        body.stampUrl ?? null,
        body.signatureText ?? null,
        body.passingScoreDefault ?? null,
        body.maxScoreDefault ?? null
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'UPDATE_SCHOOL_SETTINGS',
      entityType: 'school_config',
      entityId: 1,
      previousValue: prev,
      newValue: body,
    });

    await invalidateSchoolConfigCache(env);

    return jsonResponse({ ok: true });
  }

  if (path === '/api/academic-years' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;
    const years = await env.DB.prepare(
      `SELECT id, name, start_date as startDate, end_date as endDate, status, created_at as createdAt
       FROM academic_years ORDER BY id DESC`
    ).all();
    return jsonResponse({ academicYears: years.results });
  }

  if (path === '/api/academic-years' && method === 'POST') {
    const err = requirePermission(user, 'school.manage_years_archive');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      name?: string;
      startDate?: string;
      endDate?: string;
    } | null;

    if (!body?.name?.trim() || !body?.startDate || !body?.endDate) {
      return errorResponse('يرجى تحديد اسم السنة الدراسية وتاريخ البداية والنهاية', 'Year name and dates required', 400);
    }

    const res = await env.DB.prepare(
      `INSERT INTO academic_years (name, start_date, end_date, status) VALUES (?, ?, ?, 'upcoming')`
    )
      .bind(body.name.trim(), body.startDate, body.endDate)
      .run();

    const newYearId = res.meta.last_row_id;

    // Copy sections & exam types structure from current active year so the new year is ready for enrollment/promotion
    const activeYear = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first<{ id: number }>();
    if (activeYear) {
      const sections = await env.DB.prepare(
        `SELECT grade_id, name, room_name, capacity FROM sections WHERE academic_year_id = ?`
      )
        .bind(activeYear.id)
        .all<{ grade_id: number; name: string; room_name: string; capacity: number }>();
      for (const sec of sections.results) {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, ?, ?, ?)`
        )
          .bind(sec.grade_id, newYearId, sec.name, sec.room_name, sec.capacity)
          .run();
      }

      const examTypes = await env.DB.prepare(
        `SELECT stage_id, name_ar, name_en, category, weight_percent, max_score FROM exam_types WHERE academic_year_id = ?`
      )
        .bind(activeYear.id)
        .all<{ stage_id: number | null; name_ar: string; name_en: string; category: string; weight_percent: number; max_score: number }>();
      for (const et of examTypes.results) {
        await env.DB.prepare(
          `INSERT INTO exam_types (academic_year_id, stage_id, name_ar, name_en, category, weight_percent, max_score) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(newYearId, et.stage_id, et.name_ar, et.name_en, et.category, et.weight_percent, et.max_score)
          .run();
      }
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_ACADEMIC_YEAR',
      entityType: 'academic_years',
      entityId: newYearId,
      newValue: body,
    });

    return jsonResponse({ id: newYearId }, 201);
  }

  const promoteMatch = path.match(/^\/api\/academic-years\/(\d+)\/activate-and-promote$/);
  if (promoteMatch && method === 'POST') {
    const err = requirePermission(user, 'school.manage_years_archive');
    if (err) return err;

    const targetYearId = Number(promoteMatch[1]);
    const targetYear = await env.DB.prepare(`SELECT id, name, status FROM academic_years WHERE id = ?`)
      .bind(targetYearId)
      .first<{ id: number; name: string; status: string }>();

    if (!targetYear) {
      return errorResponse('السنة الدراسية غير موجودة', 'Academic year not found', 404);
    }

    const currentActive = await env.DB.prepare(`SELECT id, name FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first<{ id: number; name: string }>();

    let promotedCount = 0;
    let retainedCount = 0;
    let graduatedCount = 0;

    if (currentActive && currentActive.id !== targetYearId) {
      // Load all enrolled students in the active year
      const records = await env.DB.prepare(
        `SELECT sar.id, sar.student_id, sar.stage_id, sar.grade_id, sar.section_id,
                g.sort_order as grade_sort
         FROM student_academic_records sar
         JOIN grades g ON g.id = sar.grade_id
         WHERE sar.academic_year_id = ? AND sar.enrollment_status = 'enrolled'`
      )
        .bind(currentActive.id)
        .all<{
          id: number;
          student_id: number;
          stage_id: number;
          grade_id: number;
          section_id: number;
          grade_sort: number;
        }>();

      const allGrades = await env.DB.prepare(
        `SELECT id, stage_id, sort_order FROM grades WHERE is_active = 1 ORDER BY sort_order ASC`
      ).all<{ id: number; stage_id: number; sort_order: number }>();

      for (const rec of records.results) {
        // Compute student's subject pass/fail in the active year from recorded grades
        const subjStats = await env.DB.prepare(
          `SELECT sg.subject_id,
                  SUM(sg.score * et.weight_percent / NULLIF(sg.max_score, 0)) / NULLIF(SUM(et.weight_percent), 0) * sub.max_score as weighted,
                  sub.passing_score as passing_score
           FROM student_grades sg
           JOIN exam_types et ON et.id = sg.exam_type_id
           JOIN subjects sub ON sub.id = sg.subject_id
           WHERE sg.student_id = ? AND sg.academic_year_id = ?
           GROUP BY sg.subject_id`
        )
          .bind(rec.student_id, currentActive.id)
          .all<{ subject_id: number; weighted: number | null; passing_score: number }>();

        const hasRecordedGrades = subjStats.results.length > 0;
        const failedSubjects = subjStats.results.filter(
          (s) => (s.weighted ?? 0) < s.passing_score
        ).length;
        const avg = hasRecordedGrades
          ? Math.round(
              (subjStats.results.reduce((a, b) => a + (b.weighted ?? 0), 0) /
                subjStats.results.length) *
                100
            ) / 100
          : null;

        const isPassing = !hasRecordedGrades || failedSubjects === 0;

        if (isPassing) {
          const nextGrade = allGrades.results.find((g) => g.sort_order > rec.grade_sort);
          if (!nextGrade) {
            // Graduated from final grade
            await env.DB.prepare(
              `UPDATE student_academic_records SET enrollment_status = 'graduated', final_average = ? WHERE id = ?`
            )
              .bind(avg, rec.id)
              .run();
            await env.DB.prepare(`UPDATE students SET status = 'graduated' WHERE id = ?`)
              .bind(rec.student_id)
              .run();
            graduatedCount++;
          } else {
            await env.DB.prepare(
              `UPDATE student_academic_records SET enrollment_status = 'promoted', final_average = ? WHERE id = ?`
            )
              .bind(avg, rec.id)
              .run();

            let targetSec = await env.DB.prepare(
              `SELECT id FROM sections WHERE grade_id = ? AND academic_year_id = ? ORDER BY id ASC LIMIT 1`
            )
              .bind(nextGrade.id, targetYearId)
              .first<{ id: number }>();

            if (!targetSec) {
              const secRes = await env.DB.prepare(
                `INSERT INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, 'أ', '', 35)`
              )
                .bind(nextGrade.id, targetYearId)
                .run();
              targetSec = { id: secRes.meta.last_row_id };
            }

            await env.DB.prepare(
              `INSERT OR IGNORE INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
               VALUES (?, ?, ?, ?, ?, 'enrolled')`
            )
              .bind(rec.student_id, targetYearId, nextGrade.stage_id, nextGrade.id, targetSec.id)
              .run();
            promotedCount++;
          }
        } else {
          // Retain failing student in same grade in new year
          await env.DB.prepare(
            `UPDATE student_academic_records SET enrollment_status = 'retained', final_average = ? WHERE id = ?`
          )
            .bind(avg, rec.id)
            .run();

          let sameSec = await env.DB.prepare(
            `SELECT id FROM sections WHERE grade_id = ? AND academic_year_id = ? ORDER BY id ASC LIMIT 1`
          )
            .bind(rec.grade_id, targetYearId)
            .first<{ id: number }>();

          if (!sameSec) {
            const secRes = await env.DB.prepare(
              `INSERT INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, 'أ', '', 35)`
            )
              .bind(rec.grade_id, targetYearId)
              .run();
            sameSec = { id: secRes.meta.last_row_id };
          }

          await env.DB.prepare(
            `INSERT OR IGNORE INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
             VALUES (?, ?, ?, ?, ?, 'enrolled')`
          )
            .bind(rec.student_id, targetYearId, rec.stage_id, rec.grade_id, sameSec.id)
            .run();
          retainedCount++;
        }
      }

      // Archive previous active year (never delete data!)
      await env.DB.prepare(`UPDATE academic_years SET status = 'archived' WHERE id = ?`)
        .bind(currentActive.id)
        .run();
    }

    await env.DB.prepare(`UPDATE academic_years SET status = 'active' WHERE id = ?`)
      .bind(targetYearId)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'ARCHIVE_AND_PROMOTE_YEAR',
      entityType: 'academic_years',
      entityId: targetYearId,
      previousValue: currentActive,
      newValue: { targetYearId, promotedCount, retainedCount, graduatedCount },
    });

    return jsonResponse({ ok: true, promotedCount, retainedCount, graduatedCount });
  }

  if (path === '/api/structure' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearIdParam = url.searchParams.get('academicYearId');
    let yearId = yearIdParam ? Number(yearIdParam) : 0;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first<{ id: number }>();
      yearId = active?.id ?? 1;
    }

    const stages = await env.DB.prepare(
      `SELECT id, name_ar as nameAr, name_en as nameEn, code, sort_order as sortOrder, is_active as isActive
       FROM stages ORDER BY sort_order ASC`
    ).all();

    const grades = await env.DB.prepare(
      `SELECT g.id, g.stage_id as stageId, s.name_ar as stageNameAr, s.name_en as stageNameEn,
              g.name_ar as nameAr, g.name_en as nameEn, g.sort_order as sortOrder, g.is_active as isActive
       FROM grades g JOIN stages s ON s.id = g.stage_id
       ORDER BY g.sort_order ASC`
    ).all();

    const sections = await env.DB.prepare(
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
      .all();

    const subjects = await env.DB.prepare(
      `SELECT sub.id, sub.grade_id as gradeId, sub.name_ar as nameAr, sub.name_en as nameEn,
              sub.max_score as maxScore, sub.passing_score as passingScore, sub.is_active as isActive,
              g.name_ar as gradeNameAr
       FROM subjects sub JOIN grades g ON g.id = sub.grade_id
       ORDER BY g.sort_order ASC, sub.id ASC`
    ).all();

    return jsonResponse({
      academicYearId: yearId,
      stages: stages.results,
      grades: grades.results,
      sections: sections.results,
      subjects: subjects.results,
    });
  }

  const stageToggleMatch = path.match(/^\/api\/stages\/(\d+)\/toggle$/);
  if (stageToggleMatch && method === 'POST') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const stageId = Number(stageToggleMatch[1]);
    const body = (await request.json().catch(() => null)) as { isActive?: boolean } | null;
    await env.DB.prepare(`UPDATE stages SET is_active = ? WHERE id = ?`)
      .bind(body?.isActive ? 1 : 0, stageId)
      .run();
    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'TOGGLE_STAGE',
      entityType: 'stages',
      entityId: stageId,
      newValue: body,
    });
    return jsonResponse({ ok: true });
  }

  if (path === '/api/grades' && method === 'POST') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as {
      stageId?: number;
      nameAr?: string;
      nameEn?: string;
      sortOrder?: number;
    } | null;
    if (!body?.stageId || !body?.nameAr?.trim()) {
      return errorResponse('بيانات الصف غير مكتملة', 'Stage and grade Arabic name required', 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO grades (stage_id, name_ar, name_en, sort_order, is_active) VALUES (?, ?, ?, ?, 1)`
    )
      .bind(body.stageId, body.nameAr.trim(), body.nameEn?.trim() || body.nameAr.trim(), body.sortOrder ?? 99)
      .run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  const gradeToggleMatch = path.match(/^\/api\/grades\/(\d+)$/);
  if (gradeToggleMatch && method === 'PUT') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const gradeId = Number(gradeToggleMatch[1]);
    const body = (await request.json().catch(() => null)) as {
      nameAr?: string;
      nameEn?: string;
      isActive?: number;
    } | null;
    await env.DB.prepare(
      `UPDATE grades SET name_ar = COALESCE(?, name_ar), name_en = COALESCE(?, name_en), is_active = COALESCE(?, is_active) WHERE id = ?`
    )
      .bind(body?.nameAr ?? null, body?.nameEn ?? null, body?.isActive ?? null, gradeId)
      .run();
    return jsonResponse({ ok: true });
  }

  if (path === '/api/sections' && method === 'POST') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as {
      gradeId?: number;
      academicYearId?: number;
      name?: string;
      roomName?: string;
      capacity?: number;
    } | null;
    if (!body?.gradeId || !body?.academicYearId || !body?.name?.trim()) {
      return errorResponse('الصف والسنة واسم الشعبة مطلوبة', 'Grade, academic year, and section name required', 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, ?, ?, ?)`
    )
      .bind(body.gradeId, body.academicYearId, body.name.trim(), body.roomName?.trim() ?? '', body.capacity ?? 35)
      .run();
    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_SECTION',
      entityType: 'sections',
      entityId: res.meta.last_row_id,
      newValue: body,
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  if (path === '/api/subjects' && method === 'POST') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as {
      gradeId?: number;
      nameAr?: string;
      nameEn?: string;
      maxScore?: number;
      passingScore?: number;
    } | null;
    if (!body?.gradeId || !body?.nameAr?.trim()) {
      return errorResponse('الصف واسم المادة مطلوبان', 'Grade and subject name required', 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO subjects (grade_id, name_ar, name_en, max_score, passing_score, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    )
      .bind(
        body.gradeId,
        body.nameAr.trim(),
        body.nameEn?.trim() || body.nameAr.trim(),
        body.maxScore ?? 100,
        body.passingScore ?? 50
      )
      .run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  const subjectUpdateMatch = path.match(/^\/api\/subjects\/(\d+)$/);
  if (subjectUpdateMatch && method === 'PUT') {
    const err = requirePermission(user, 'academics.manage_structure');
    if (err) return err;
    const subId = Number(subjectUpdateMatch[1]);
    const body = (await request.json().catch(() => null)) as {
      nameAr?: string;
      maxScore?: number;
      passingScore?: number;
      isActive?: number;
    } | null;
    await env.DB.prepare(
      `UPDATE subjects SET
        name_ar = COALESCE(?, name_ar),
        max_score = COALESCE(?, max_score),
        passing_score = COALESCE(?, passing_score),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`
    )
      .bind(body?.nameAr ?? null, body?.maxScore ?? null, body?.passingScore ?? null, body?.isActive ?? null, subId)
      .run();
    return jsonResponse({ ok: true });
  }

  return null;
}
