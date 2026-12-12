import { hasAnyPermission, hasPermission, type Permission } from '../../../shared/permissions';
import type { AuthUser, UserRole } from '../../../shared/types';
import { errorResponse, type WorkerEnv } from '../types';
import { hashSessionToken } from './crypto';

export async function authenticateRequest(
  request: Request,
  env: WorkerEnv
): Promise<AuthUser | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;

  const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
  const row = await env.DB.prepare(
    `SELECT u.id, u.phone, u.full_name as fullName, u.role, u.is_active as isActive,
            u.must_change_password as mustChangePassword, u.avatar_url as avatarUrl,
            u.created_at as createdAt, s.expires_at as expiresAt
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first<AuthUser & { expiresAt: string }>();

  if (!row || !row.isActive) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    return null;
  }

  return {
    id: row.id,
    phone: row.phone,
    fullName: row.fullName,
    role: row.role as UserRole,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt,
  };
}

export function requireAuth(user: AuthUser | null): Response | null {
  if (!user) {
    return errorResponse('يجب تسجيل الدخول أولاً', 'Authentication required', 401);
  }
  return null;
}

export function requirePermission(
  user: AuthUser | null,
  permission: Permission
): Response | null {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  if (user!.mustChangePassword) {
    return errorResponse(
      'يجب تعيين كلمة مرور جديدة قبل متابعة استخدام النظام',
      'Password change required before accessing resources',
      403
    );
  }
  if (!hasPermission(user!.role, permission)) {
    return errorResponse('ليس لديك صلاحية تنفيذ هذا الإجراء', 'Forbidden: insufficient permissions', 403);
  }
  return null;
}

export function requireAnyPermission(
  user: AuthUser | null,
  permissions: Permission[]
): Response | null {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  if (user!.mustChangePassword) {
    return errorResponse(
      'يجب تعيين كلمة مرور جديدة قبل متابعة استخدام النظام',
      'Password change required before accessing resources',
      403
    );
  }
  if (!hasAnyPermission(user!.role, permissions)) {
    return errorResponse('ليس لديك صلاحية الوصول إلى هذه البيانات', 'Forbidden', 403);
  }
  return null;
}

export async function getAuthorizedStudentIdsForUser(
  env: WorkerEnv,
  user: AuthUser
): Promise<number[] | 'all'> {
  if (user.role === 'principal' || user.role === 'vice_admin' || user.role === 'accountant' || user.role === 'teacher') {
    return 'all';
  }
  if (user.role === 'student') {
    const row = await env.DB.prepare(`SELECT id FROM students WHERE user_id = ?`).bind(user.id).first<{ id: number }>();
    return row ? [row.id] : [];
  }
  if (user.role === 'parent') {
    const rows = await env.DB.prepare(`SELECT student_id FROM parent_students WHERE parent_user_id = ?`)
      .bind(user.id)
      .all<{ student_id: number }>();
    return rows.results.map((r) => r.student_id);
  }
  return [];
}
