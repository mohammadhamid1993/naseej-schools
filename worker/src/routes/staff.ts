import { requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { hashPassword } from '../lib/crypto';
import { errorResponse, jsonResponse, type RequestContext } from '../types';

export async function handleStaffRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/staff' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const rows = await env.DB.prepare(
      `SELECT id, user_id as userId, full_name as fullName, phone, national_id as nationalId,
              address, job_title as jobTitle, staff_type as staffType, specialty,
              base_salary as baseSalary, status, hire_date as hireDate
       FROM staff_profiles ORDER BY id DESC`
    ).all();

    return jsonResponse({ staff: rows.results });
  }

  if (path === '/api/staff' && method === 'POST') {
    const err = requirePermission(user, 'staff.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      fullName?: string;
      phone?: string;
      nationalId?: string;
      address?: string;
      jobTitle?: string;
      staffType?: 'teacher' | 'admin_staff' | 'service_staff';
      specialty?: string;
      baseSalary?: number;
      hireDate?: string;
      createUserAccount?: boolean;
      accountRole?: 'teacher' | 'vice_admin' | 'accountant';
      password?: string;
    } | null;

    if (!body?.fullName?.trim() || !body?.phone?.trim() || !body?.jobTitle?.trim()) {
      return errorResponse('الاسم ورقم الهاتف والمسمى الوظيفي مطلوبة', 'Name, phone, and job title required', 400);
    }

    const dup = await env.DB.prepare(`SELECT id FROM staff_profiles WHERE phone = ?`).bind(body.phone.trim()).first();
    if (dup) {
      return errorResponse('رقم الهاتف مسجل لموظف آخر', 'Staff phone already exists', 409);
    }

    let linkedUserId: number | null = null;
    if (body.createUserAccount && body.password && body.password.length >= 6) {
      const existingUser = await env.DB.prepare(`SELECT id FROM users WHERE phone = ?`).bind(body.phone.trim()).first();
      if (existingUser) {
        return errorResponse('رقم الهاتف مرتبط بحساب مستخدم مسبقاً', 'Phone already registered as user', 409);
      }
      const role = body.accountRole ?? (body.staffType === 'teacher' ? 'teacher' : 'vice_admin');
      const pHash = await hashPassword(body.password);
      const uRes = await env.DB.prepare(
        `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
         VALUES (?, ?, ?, ?, 1, 1)`
      )
        .bind(body.phone.trim(), body.fullName.trim(), role, pHash)
        .run();
      linkedUserId = uRes.meta.last_row_id;
    }

    const res = await env.DB.prepare(
      `INSERT INTO staff_profiles (user_id, full_name, phone, national_id, address, job_title, staff_type, specialty, base_salary, status, hire_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    )
      .bind(
        linkedUserId,
        body.fullName.trim(),
        body.phone.trim(),
        body.nationalId?.trim() ?? '',
        body.address?.trim() ?? '',
        body.jobTitle.trim(),
        body.staffType ?? 'teacher',
        body.specialty?.trim() ?? '',
        body.baseSalary ?? 0,
        body.hireDate || new Date().toISOString().slice(0, 10)
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_STAFF',
      entityType: 'staff_profiles',
      entityId: res.meta.last_row_id,
      newValue: { fullName: body.fullName, jobTitle: body.jobTitle, staffType: body.staffType },
    });

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  const staffUpdateMatch = path.match(/^\/api\/staff\/(\d+)$/);
  if (staffUpdateMatch && method === 'PUT') {
    const err = requirePermission(user, 'staff.manage');
    if (err) return err;

    const staffId = Number(staffUpdateMatch[1]);
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return errorResponse('بيانات غير صالحة', 'Invalid payload', 400);

    await env.DB.prepare(
      `UPDATE staff_profiles SET
        full_name = COALESCE(?, full_name),
        phone = COALESCE(?, phone),
        national_id = COALESCE(?, national_id),
        address = COALESCE(?, address),
        job_title = COALESCE(?, job_title),
        specialty = COALESCE(?, specialty),
        base_salary = COALESCE(?, base_salary),
        status = COALESCE(?, status)
       WHERE id = ?`
    )
      .bind(
        body.fullName ?? null,
        body.phone ?? null,
        body.nationalId ?? null,
        body.address ?? null,
        body.jobTitle ?? null,
        body.specialty ?? null,
        body.baseSalary ?? null,
        body.status ?? null,
        staffId
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'UPDATE_STAFF',
      entityType: 'staff_profiles',
      entityId: staffId,
      newValue: body,
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/teacher-assignments' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const rows = await env.DB.prepare(
      `SELECT ta.id, ta.teacher_user_id as teacherUserId, u.full_name as teacherName,
              ta.section_id as sectionId, sec.name as sectionName, g.name_ar as gradeNameAr,
              ta.subject_id as subjectId, sub.name_ar as subjectNameAr
       FROM teacher_assignments ta
       JOIN users u ON u.id = ta.teacher_user_id
       JOIN sections sec ON sec.id = ta.section_id
       JOIN grades g ON g.id = sec.grade_id
       JOIN subjects sub ON sub.id = ta.subject_id
       WHERE ta.academic_year_id = ?`
    )
      .bind(yearId)
      .all();
    return jsonResponse({ assignments: rows.results });
  }

  if (path === '/api/teacher-assignments' && method === 'POST') {
    const err = requirePermission(user, 'staff.manage');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as {
      teacherUserId?: number;
      academicYearId?: number;
      sectionId?: number;
      subjectId?: number;
    } | null;
    if (!body?.teacherUserId || !body?.academicYearId || !body?.sectionId || !body?.subjectId) {
      return errorResponse('جميع الحقول مطلوبة', 'All fields required', 400);
    }
    await env.DB.prepare(
      `INSERT OR IGNORE INTO teacher_assignments (teacher_user_id, academic_year_id, section_id, subject_id)
       VALUES (?, ?, ?, ?)`
    )
      .bind(body.teacherUserId, body.academicYearId, body.sectionId, body.subjectId)
      .run();
    return jsonResponse({ ok: true }, 201);
  }

  if (path === '/api/leaves' && method === 'GET') {
    const err = requirePermission(user, 'leaves.manage');
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT l.id, l.staff_id as staffId, sp.full_name as staffName, l.leave_type as leaveType,
              l.start_date as startDate, l.end_date as endDate, l.days_count as daysCount,
              l.notes, l.recorded_by as recordedBy, u.full_name as recordedByName, l.created_at as createdAt
       FROM staff_leaves l
       JOIN staff_profiles sp ON sp.id = l.staff_id
       JOIN users u ON u.id = l.recorded_by
       ORDER BY l.id DESC`
    ).all();
    return jsonResponse({ leaves: rows.results });
  }

  if (path === '/api/leaves' && method === 'POST') {
    const err = requirePermission(user, 'leaves.manage');
    if (err) return err;
    const body = (await request.json().catch(() => null)) as {
      staffId?: number;
      leaveType?: 'annual' | 'sick' | 'emergency' | 'unpaid';
      startDate?: string;
      endDate?: string;
      daysCount?: number;
      notes?: string;
    } | null;
    if (!body?.staffId || !body?.leaveType || !body?.startDate || !body?.endDate) {
      return errorResponse('بيانات الإجازة غير مكتملة', 'Leave details required', 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO staff_leaves (staff_id, leave_type, start_date, end_date, days_count, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.staffId,
        body.leaveType,
        body.startDate,
        body.endDate,
        body.daysCount ?? 1,
        body.notes?.trim() ?? '',
        user!.id
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'RECORD_STAFF_LEAVE',
      entityType: 'staff_leaves',
      entityId: res.meta.last_row_id,
      newValue: body,
    });

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  return null;
}
