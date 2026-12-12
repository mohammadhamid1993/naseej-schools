import { hasPermission } from '../../../shared/permissions';
import type { UserRole } from '../../../shared/types';
import { getAuthorizedStudentIdsForUser, requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import {
  generateOneTimePin,
  generateRandomToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../lib/crypto';
import {
  checkAuthRateLimit,
  clearAuthFailure,
  getCachedSchoolConfig,
  invalidateSchoolConfigCache,
  recordAuthFailure,
  setCachedSchoolConfig,
} from '../lib/kv';
import { errorResponse, jsonResponse, methodNotAllowedResponse, type RequestContext } from '../types';

function formatWhatsAppE164(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('07') && digits.length >= 10) {
    digits = `964${digits.slice(1)}`;
  } else if (digits.startsWith('7') && digits.length === 10) {
    digits = `964${digits}`;
  } else if (digits.startsWith('0')) {
    digits = `964${digits.slice(1)}`;
  }
  return digits;
}

export async function handleAuthRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/auth/bootstrap-status' && method === 'GET') {
    const countRow = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM users`).first<{ cnt: number }>();
    let school = await getCachedSchoolConfig<Record<string, unknown>>(env);
    if (!school) {
      school = await env.DB.prepare(
        `SELECT id, school_name_ar as schoolNameAr, school_name_en as schoolNameEn,
                instance_code as instanceCode, principal_name as principalName,
                phone, email, address, city, logo_url as logoUrl, stamp_url as stampUrl,
                signature_text as signatureText, currency,
                passing_score_default as passingScoreDefault, max_score_default as maxScoreDefault,
                updated_at as updatedAt
         FROM school_config WHERE id = 1`
      ).first();
      if (school) {
        await setCachedSchoolConfig(env, school);
      }
    }
    return jsonResponse({ needsSetup: (countRow?.cnt ?? 0) === 0, school });
  }

  if (path === '/api/auth/bootstrap-admin' && method === 'POST') {
    const countRow = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM users`).first<{ cnt: number }>();
    if ((countRow?.cnt ?? 0) > 0) {
      return errorResponse('تم تأسيس حساب المدير مسبقاً', 'Principal account already initialized', 409);
    }

    const body = (await request.json().catch(() => null)) as {
      fullName?: string;
      phone?: string;
      password?: string;
    } | null;

    const fullName = body?.fullName?.trim() ?? '';
    const phone = body?.phone?.trim() ?? '';
    const password = body?.password ?? '';

    if (fullName.length < 3 || phone.length < 8 || password.length < 6) {
      return errorResponse(
        'يرجى إدخال الاسم الكامل ورقم الهاتف وكلمة مرور لا تقل عن 6 أحرف',
        'Full name, valid phone, and password (min 6 chars) are required',
        400
      );
    }

    const passwordHash = await hashPassword(password);
    const res = await env.DB.prepare(
      `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
       VALUES (?, ?, 'principal', ?, 1, 0)`
    )
      .bind(phone, fullName, passwordHash)
      .run();

    await env.DB.prepare(`UPDATE school_config SET principal_name = ? WHERE id = 1`).bind(fullName).run();
    await invalidateSchoolConfigCache(env);

    const userId = res.meta.last_row_id;
    const rawToken = generateRandomToken(32);
    const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
    const sessionId = generateRandomToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    )
      .bind(sessionId, userId, tokenHash, expiresAt)
      .run();

    await writeAuditLog(env.DB, {
      userId,
      userName: fullName,
      userRole: 'principal',
      action: 'BOOTSTRAP_PRINCIPAL',
      entityType: 'users',
      entityId: userId,
      newValue: { phone, fullName, role: 'principal' },
    });

    const createdUser = await env.DB.prepare(
      `SELECT id, phone, full_name as fullName, role, is_active as isActive,
              must_change_password as mustChangePassword, avatar_url as avatarUrl, created_at as createdAt
       FROM users WHERE id = ?`
    )
      .bind(userId)
      .first();

    return jsonResponse({ token: rawToken, user: createdUser }, 201);
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      password?: string;
    } | null;

    const phone = body?.phone?.trim() ?? '';
    const password = body?.password ?? '';

    if (!phone || !password) {
      return errorResponse('يرجى إدخال رقم الهاتف وكلمة المرور', 'Phone and password required', 400);
    }

    const loginRl = await checkAuthRateLimit(env, 'login', phone, 10);
    if (loginRl.blocked) {
      return errorResponse(
        'تم تجاوز الحد المسموح لمحاولات الدخول. يرجى المحاولة بعد 15 دقيقة.',
        'Too many failed login attempts. Try again later.',
        429
      );
    }

    const dbUser = await env.DB.prepare(
      `SELECT id, phone, full_name as fullName, role, password_hash as passwordHash,
              is_active as isActive, must_change_password as mustChangePassword,
              avatar_url as avatarUrl, created_at as createdAt
       FROM users WHERE phone = ?`
    )
      .bind(phone)
      .first<{
        id: number;
        phone: string;
        fullName: string;
        role: UserRole;
        passwordHash: string;
        isActive: number;
        mustChangePassword: number;
        avatarUrl: string | null;
        createdAt: string;
      }>();

    if (!dbUser || !dbUser.isActive) {
      await recordAuthFailure(env, 'login', phone);
      return errorResponse('بيانات الدخول غير صحيحة أو الحساب معطل', 'Invalid credentials or inactive account', 401);
    }

    let valid = await verifyPassword(password, dbUser.passwordHash);
    let forceChange = dbUser.mustChangePassword === 1;

    // Also check one-time temporary reset token issued by school administration
    if (!valid) {
      const resetRow = await env.DB.prepare(
        `SELECT id, otp_hash as otpHash, otp_expires_at as otpExpiresAt
         FROM password_reset_requests
         WHERE user_id = ? AND status = 'issued'
         ORDER BY id DESC LIMIT 1`
      )
        .bind(dbUser.id)
        .first<{ id: number; otpHash: string | null; otpExpiresAt: string | null }>();

      if (
        resetRow?.otpHash &&
        resetRow.otpExpiresAt &&
        new Date(resetRow.otpExpiresAt).getTime() > Date.now()
      ) {
        const otpMatches = await verifyPassword(password, resetRow.otpHash);
        if (otpMatches) {
          valid = true;
          forceChange = true;
          await env.DB.prepare(`UPDATE users SET must_change_password = 1 WHERE id = ?`)
            .bind(dbUser.id)
            .run();
          await env.DB.prepare(
            `UPDATE password_reset_requests SET status = 'completed', otp_hash = NULL WHERE id = ?`
          )
            .bind(resetRow.id)
            .run();
          await writeAuditLog(env.DB, {
            userId: dbUser.id,
            userName: dbUser.fullName,
            userRole: dbUser.role,
            action: 'LOGIN_WITH_RESET_TOKEN',
            entityType: 'password_reset_requests',
            entityId: resetRow.id,
          });
        }
      }
    }

    if (!valid) {
      await recordAuthFailure(env, 'login', phone);
      return errorResponse('بيانات الدخول غير صحيحة', 'Invalid phone or password', 401);
    }

    await clearAuthFailure(env, 'login', phone);

    const rawToken = generateRandomToken(32);
    const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
    const sessionId = generateRandomToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    )
      .bind(sessionId, dbUser.id, tokenHash, expiresAt)
      .run();

    return jsonResponse({
      token: rawToken,
      user: {
        id: dbUser.id,
        phone: dbUser.phone,
        fullName: dbUser.fullName,
        role: dbUser.role,
        isActive: dbUser.isActive,
        mustChangePassword: forceChange ? 1 : 0,
        avatarUrl: dbUser.avatarUrl,
        createdAt: dbUser.createdAt,
      },
    });
  }

  if (path === '/api/auth/verify-reset-code' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      code?: string;
    } | null;

    const phone = body?.phone?.trim() ?? '';
    const code = body?.code?.trim() ?? '';
    if (!phone || !code) {
      return errorResponse('يرجى إدخال رقم الهاتف ورمز الاستعادة المؤقت', 'Phone and recovery code required', 400);
    }

    const otpRl = await checkAuthRateLimit(env, 'otp', phone, 6);
    if (otpRl.blocked) {
      return errorResponse(
        'تم تجاوز محاولات التحقق من الرمز المؤقت. يرجى الانتظار 15 دقيقة.',
        'Too many verification attempts.',
        429
      );
    }

    const dbUser = await env.DB.prepare(
      `SELECT id, phone, full_name as fullName, role, is_active as isActive,
              avatar_url as avatarUrl, created_at as createdAt
       FROM users WHERE phone = ?`
    )
      .bind(phone)
      .first<{
        id: number;
        phone: string;
        fullName: string;
        role: UserRole;
        isActive: number;
        avatarUrl: string | null;
        createdAt: string;
      }>();

    if (!dbUser || !dbUser.isActive) {
      await recordAuthFailure(env, 'otp', phone);
      return errorResponse('بيانات التحقق غير صحيحة أو الحساب معطل', 'Invalid code or inactive account', 401);
    }

    const resetRow = await env.DB.prepare(
      `SELECT id, otp_hash as otpHash, otp_expires_at as otpExpiresAt
       FROM password_reset_requests
       WHERE user_id = ? AND status = 'issued'
       ORDER BY id DESC LIMIT 1`
    )
      .bind(dbUser.id)
      .first<{ id: number; otpHash: string | null; otpExpiresAt: string | null }>();

    if (
      !resetRow?.otpHash ||
      !resetRow.otpExpiresAt ||
      new Date(resetRow.otpExpiresAt).getTime() <= Date.now()
    ) {
      await recordAuthFailure(env, 'otp', phone);
      return errorResponse('رمز الاستعادة غير موجود أو منتهي الصلاحية', 'Recovery code invalid or expired', 401);
    }

    const otpMatches = await verifyPassword(code, resetRow.otpHash);
    if (!otpMatches) {
      await recordAuthFailure(env, 'otp', phone);
      return errorResponse('رمز الاستعادة المؤقت غير صحيح', 'Invalid recovery code', 401);
    }

    await clearAuthFailure(env, 'otp', phone);

    await env.DB.prepare(`UPDATE users SET must_change_password = 1 WHERE id = ?`).bind(dbUser.id).run();
    await env.DB.prepare(
      `UPDATE password_reset_requests SET status = 'completed', otp_hash = NULL WHERE id = ?`
    )
      .bind(resetRow.id)
      .run();

    const rawToken = generateRandomToken(32);
    const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
    const sessionId = generateRandomToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    )
      .bind(sessionId, dbUser.id, tokenHash, expiresAt)
      .run();

    await writeAuditLog(env.DB, {
      userId: dbUser.id,
      userName: dbUser.fullName,
      userRole: dbUser.role,
      action: 'VERIFY_PASSWORD_RESET_CODE',
      entityType: 'password_reset_requests',
      entityId: resetRow.id,
    });

    return jsonResponse({
      token: rawToken,
      user: {
        id: dbUser.id,
        phone: dbUser.phone,
        fullName: dbUser.fullName,
        role: dbUser.role,
        isActive: dbUser.isActive,
        mustChangePassword: 1,
        avatarUrl: dbUser.avatarUrl,
        createdAt: dbUser.createdAt,
      },
    });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const tokenHash = await hashSessionToken(authHeader.slice(7).trim(), env.SESSION_SECRET);
      await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    }
    return jsonResponse({ ok: true });
  }

  if (path === '/api/auth/me' && method === 'GET') {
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

    const activeYear = await env.DB.prepare(
      `SELECT id, name, start_date as startDate, end_date as endDate, status, created_at as createdAt
       FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`
    ).first();

    const authorizedStudents = await getAuthorizedStudentIdsForUser(env, user!);

    return jsonResponse({
      user,
      school,
      activeYear,
      linkedStudentIds: authorizedStudents === 'all' ? null : authorizedStudents,
    });
  }

  if (path === '/api/auth/change-password' && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      currentPassword?: string;
      newPassword?: string;
    } | null;

    const newPassword = body?.newPassword ?? '';
    if (newPassword.length < 6) {
      return errorResponse('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل', 'New password min 6 chars', 400);
    }

    if (!user!.mustChangePassword) {
      const dbRow = await env.DB.prepare(`SELECT password_hash as passwordHash FROM users WHERE id = ?`)
        .bind(user!.id)
        .first<{ passwordHash: string }>();
      if (!dbRow || !(await verifyPassword(body?.currentPassword ?? '', dbRow.passwordHash))) {
        return errorResponse('كلمة المرور الحالية غير صحيحة', 'Current password is incorrect', 400);
      }
    }

    const newHash = await hashPassword(newPassword);
    await env.DB.prepare(
      `UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(newHash, user!.id)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CHANGE_PASSWORD',
      entityType: 'users',
      entityId: user!.id,
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/auth/request-password-reset' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      notes?: string;
    } | null;

    const phone = body?.phone?.trim() ?? '';
    if (phone.length < 7) {
      return errorResponse('يرجى إدخال رقم هاتف صحيح', 'Valid phone number required', 400);
    }

    const resetRl = await checkAuthRateLimit(env, 'reset_req', phone, 5);
    if (resetRl.blocked) {
      return errorResponse(
        'تم إرسال عدة طلبات استعادة لهذا الرقم مؤخراً. يرجى انتظار رد الإدارة.',
        'Too many password reset requests for this phone',
        429
      );
    }
    await recordAuthFailure(env, 'reset_req', phone);

    const foundUser = await env.DB.prepare(`SELECT id, full_name, role FROM users WHERE phone = ?`)
      .bind(phone)
      .first<{ id: number; full_name: string; role: string }>();

    await env.DB.prepare(
      `INSERT INTO password_reset_requests (phone, user_id, status, whatsapp_status, notes)
       VALUES (?, ?, 'pending', 'not_sent', ?)`
    )
      .bind(phone, foundUser?.id ?? null, body?.notes?.trim() ?? '')
      .run();

    await writeAuditLog(env.DB, {
      userId: foundUser?.id ?? null,
      userName: foundUser?.full_name ?? phone,
      userRole: foundUser?.role ?? 'anonymous',
      action: 'REQUEST_PASSWORD_RESET',
      entityType: 'password_reset_requests',
      entityId: phone,
    });

    return jsonResponse({
      ok: true,
      message: 'تم استلام طلب استعادة كلمة المرور وسيتم تجهيز رمز مؤقت من قبل إدارة المدرسة وإرساله عبر واتساب.',
    });
  }

  if (path === '/api/users' && method === 'GET') {
    const err =
      user && (hasPermission(user.role, 'users.manage_accounts') || hasPermission(user.role, 'communications.send_admin_message'))
        ? null
        : requirePermission(user, 'users.manage_accounts');
    if (err) return err;

    const roleFilter = url.searchParams.get('role');
    const query = roleFilter
      ? `SELECT id, phone, full_name as fullName, role, is_active as isActive, must_change_password as mustChangePassword, created_at as createdAt FROM users WHERE role = ? ORDER BY id DESC`
      : `SELECT id, phone, full_name as fullName, role, is_active as isActive, must_change_password as mustChangePassword, created_at as createdAt FROM users ORDER BY id DESC`;

    const rows = roleFilter
      ? await env.DB.prepare(query).bind(roleFilter).all()
      : await env.DB.prepare(query).all();

    return jsonResponse({ users: rows.results });
  }

  if (path === '/api/users' && method === 'POST') {
    const err = requirePermission(user, 'users.manage_accounts');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      fullName?: string;
      role?: UserRole;
      password?: string;
    } | null;

    const phone = body?.phone?.trim() ?? '';
    const fullName = body?.fullName?.trim() ?? '';
    const role = body?.role;
    const password = body?.password ?? '';

    const validRoles: UserRole[] = ['principal', 'vice_admin', 'accountant', 'teacher', 'student', 'parent'];
    if (!phone || !fullName || !role || !validRoles.includes(role) || password.length < 6) {
      return errorResponse(
        'البيانات غير مكتملة أو كلمة المرور أقل من 6 أحرف',
        'Valid phone, fullName, role, and password (min 6 chars) required',
        400
      );
    }

    if (user!.role === 'accountant' && role !== 'student' && role !== 'parent') {
      return errorResponse(
        'صلاحية المحاسب تقتصر على إنشاء حسابات الطلاب وأولياء الأمور فقط',
        'Accountant can only create student or parent accounts',
        403
      );
    }

    if (user!.role === 'vice_admin' && role === 'principal') {
      return errorResponse('لا يمكن للمعاون إنشاء حساب مدير مدرسة', 'Vice admin cannot create principal', 403);
    }

    const existing = await env.DB.prepare(`SELECT id FROM users WHERE phone = ?`).bind(phone).first();
    if (existing) {
      return errorResponse('رقم الهاتف مسجل مسبقاً', 'Phone number already exists', 409);
    }

    const hash = await hashPassword(password);
    const res = await env.DB.prepare(
      `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
       VALUES (?, ?, ?, ?, 1, 1)`
    )
      .bind(phone, fullName, role, hash)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_USER',
      entityType: 'users',
      entityId: res.meta.last_row_id,
      newValue: { phone, fullName, role },
    });

    return jsonResponse({ id: res.meta.last_row_id, phone, fullName, role }, 201);
  }

  const userStatusMatch = path.match(/^\/api\/users\/(\d+)\/status$/);
  if (userStatusMatch && method === 'PATCH') {
    const err = requirePermission(user, 'users.manage_accounts');
    if (err) return err;
    if (user!.role === 'accountant') {
      return errorResponse('غير مصرح بتعديل حالة الحسابات', 'Forbidden', 403);
    }

    const targetId = Number(userStatusMatch[1]);
    if (targetId === user!.id) {
      return errorResponse('لا يمكن تعطيل حسابك الحالي', 'Cannot deactivate own account', 400);
    }

    const body = (await request.json().catch(() => null)) as { isActive?: boolean } | null;
    const isActive = body?.isActive ? 1 : 0;

    await env.DB.prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(isActive, targetId)
      .run();
    if (!isActive) {
      await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId).run();
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      entityType: 'users',
      entityId: targetId,
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/password-resets' && method === 'GET') {
    const err = requirePermission(user, 'password_reset.handle');
    if (err) return err;

    const rows = await env.DB.prepare(
      `SELECT r.id, r.phone, r.user_id as userId, u.full_name as userName, u.role as userRole,
              (SELECT pu.phone FROM students st
               JOIN parent_students ps ON ps.student_id = st.id
               JOIN users pu ON pu.id = ps.parent_user_id
               WHERE st.user_id = r.user_id ORDER BY ps.id ASC LIMIT 1) as parentPhone,
              (SELECT pu.full_name FROM students st
               JOIN parent_students ps ON ps.student_id = st.id
               JOIN users pu ON pu.id = ps.parent_user_id
               WHERE st.user_id = r.user_id ORDER BY ps.id ASC LIMIT 1) as parentName,
              r.status, r.whatsapp_status as whatsappStatus, r.notes,
              r.requested_at as requestedAt, r.handled_by as handledBy, r.handled_at as handledAt
       FROM password_reset_requests r
       LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.id DESC`
    ).all();

    return jsonResponse({ requests: rows.results });
  }

  const resetIssueMatch = path.match(/^\/api\/password-resets\/(\d+)\/issue$/);
  if (resetIssueMatch && method === 'POST') {
    const err = requirePermission(user, 'password_reset.handle');
    if (err) return err;

    const reqId = Number(resetIssueMatch[1]);
    const resetReq = await env.DB.prepare(
      `SELECT r.id, r.phone, r.user_id as userId, u.full_name as userName, u.role as userRole
       FROM password_reset_requests r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`
    )
      .bind(reqId)
      .first<{ id: number; phone: string; userId: number | null; userName: string | null; userRole: string | null }>();

    if (!resetReq || !resetReq.userId) {
      return errorResponse(
        'رقم الهاتف غير مرتبط بحساب مسجل في النظام',
        'Phone number does not match any registered account',
        404
      );
    }

    let parentPhone: string | null = null;
    let parentName: string | null = null;
    if (resetReq.userRole === 'student') {
      const parentRow = await env.DB.prepare(
        `SELECT pu.phone, pu.full_name as fullName
         FROM students st
         JOIN parent_students ps ON ps.student_id = st.id
         JOIN users pu ON pu.id = ps.parent_user_id
         WHERE st.user_id = ?
         ORDER BY ps.id ASC LIMIT 1`
      )
        .bind(resetReq.userId)
        .first<{ phone: string; fullName: string }>();
      parentPhone = parentRow?.phone ?? null;
      parentName = parentRow?.fullName ?? null;
    }

    const oneTimePin = generateOneTimePin();
    const otpHash = await hashPassword(oneTimePin);
    const otpExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const school = await env.DB.prepare(`SELECT school_name_ar as name FROM school_config WHERE id = 1`).first<{ name: string }>();
    const schoolName = school?.name ?? 'مدرسة المتميزين الأهلية';

    const whatsappTargetPhone = parentPhone || resetReq.phone;
    const e164Phone = formatWhatsAppE164(whatsappTargetPhone);
    const whatsappMessage = [
      `${schoolName} - نسيج مدارس`,
      `مرحباً${parentName ? ` ${parentName}` : ''}`,
      `رمز استعادة كلمة المرور المؤقت (لمرة واحدة) للحساب (${resetReq.userName ?? resetReq.phone} - ${resetReq.phone}): ${oneTimePin}`,
      `يرجى الدخول إلى النظام باستخدام الرمز وتعيين كلمة مرور جديدة فوراً.`,
    ].join('\n');

    const whatsappUrl = e164Phone
      ? `https://wa.me/${e164Phone}?text=${encodeURIComponent(whatsappMessage)}`
      : '';

    await env.DB.prepare(
      `UPDATE password_reset_requests
       SET status = 'issued', otp_hash = ?, otp_expires_at = ?,
           whatsapp_status = 'manual_ready', handled_by = ?, handled_at = datetime('now')
       WHERE id = ?`
    )
      .bind(otpHash, otpExpiresAt, user!.id, reqId)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'ISSUE_PASSWORD_RESET_OTP',
      entityType: 'password_reset_requests',
      entityId: reqId,
      newValue: { targetPhone: resetReq.phone, whatsappTargetPhone, whatsappStatus: 'manual_ready' },
    });

    return jsonResponse({
      ok: true,
      oneTimePin,
      recipientPhone: resetReq.phone,
      whatsappTargetPhone,
      parentName,
      userName: resetReq.userName,
      schoolName,
      whatsappMessage,
      whatsappUrl,
    });
  }

  const resetWaOpenedMatch = path.match(/^\/api\/password-resets\/(\d+)\/whatsapp-opened$/);
  if (resetWaOpenedMatch && method === 'POST') {
    const err = requirePermission(user, 'password_reset.handle');
    if (err) return err;

    const reqId = Number(resetWaOpenedMatch[1]);
    await env.DB.prepare(
      `UPDATE password_reset_requests SET whatsapp_status = 'whatsapp_opened' WHERE id = ?`
    )
      .bind(reqId)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'OPEN_WHATSAPP_RESET_LINK',
      entityType: 'password_reset_requests',
      entityId: reqId,
    });

    return jsonResponse({ ok: true });
  }

  const resetRejectMatch = path.match(/^\/api\/password-resets\/(\d+)\/reject$/);
  if (resetRejectMatch && method === 'POST') {
    const err = requirePermission(user, 'password_reset.handle');
    if (err) return err;

    const reqId = Number(resetRejectMatch[1]);
    await env.DB.prepare(
      `UPDATE password_reset_requests
       SET status = 'rejected', otp_hash = NULL, handled_by = ?, handled_at = datetime('now')
       WHERE id = ?`
    )
      .bind(user!.id, reqId)
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'REJECT_PASSWORD_RESET',
      entityType: 'password_reset_requests',
      entityId: reqId,
    });

    return jsonResponse({ ok: true });
  }

  const authMethodMap: Record<string, string[]> = {
    '/api/auth/bootstrap-status': ['GET'],
    '/api/auth/bootstrap-admin': ['POST'],
    '/api/auth/login': ['POST'],
    '/api/auth/verify-reset-code': ['POST'],
    '/api/auth/logout': ['POST'],
    '/api/auth/me': ['GET'],
    '/api/auth/change-password': ['POST'],
    '/api/auth/request-password-reset': ['POST'],
    '/api/users': ['GET', 'POST'],
    '/api/password-resets': ['GET'],
  };
  if (authMethodMap[path]) {
    return methodNotAllowedResponse(authMethodMap[path]);
  }

  return null;
}
