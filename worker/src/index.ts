import { authenticateRequest } from './lib/auth';
import { writeAuditLog } from './lib/audit';
import { ensureDatabaseSchema } from './lib/schema';
import { handleAcademicRoutes } from './routes/academics';
import { handleAuthRoutes } from './routes/auth';
import { handleCommunicationRoutes } from './routes/communications';
import { handleFinanceRoutes } from './routes/finance';
import { handleOperationRoutes, runBackupSnapshot } from './routes/operations';
import { handlePwaRoutes } from './routes/pwa';
import { handleSchoolRoutes } from './routes/school';
import { handleStaffRoutes } from './routes/staff';
import { handleStudentRoutes } from './routes/students';
import { errorResponse, jsonResponse, type ExecutionContextLike, type WorkerEnv } from './types';

function resolveAllowedCorsOrigin(request: Request, url: URL, env: WorkerEnv): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  if (origin === url.origin) return origin;

  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return origin;
    }
  } catch {
    return null;
  }

  const configured = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(origin)) {
    return origin;
  }
  return null;
}

function withCorsHeaders(response: Response, allowedOrigin: string | null): Response {
  if (!allowedOrigin) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', allowedOrigin);
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, If-None-Match');
  headers.set('Access-Control-Expose-Headers', 'ETag');
  headers.set('Vary', 'Origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv, execCtx?: ExecutionContextLike): Promise<Response> {
    const rawUrl = new URL(request.url);
    const normalizedPathname =
      !rawUrl.pathname.startsWith('/api/files/') && rawUrl.pathname.length > 1 && rawUrl.pathname.endsWith('/')
        ? rawUrl.pathname.slice(0, -1)
        : rawUrl.pathname;
    const url = new URL(rawUrl.toString());
    url.pathname = normalizedPathname;

    const allowedOrigin = resolveAllowedCorsOrigin(request, url, env);

    // Non-API requests are served via Cloudflare Worker Static Assets when configured
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/api') {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return errorResponse('المسار المطلوب غير موجود', 'Route not found', 404);
    }

    if (request.method === 'OPTIONS') {
      const headers = new Headers();
      if (allowedOrigin) {
        headers.set('Access-Control-Allow-Origin', allowedOrigin);
        headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, If-None-Match');
        headers.set('Access-Control-Max-Age', '86400');
        headers.set('Vary', 'Origin');
      }
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      let dbOk = false;
      let schemaOk = false;
      let bucketOk = false;
      let kvOk = false;
      try {
        const row = await env.DB.prepare('SELECT 1 as ok').first<{ ok: number }>();
        dbOk = row?.ok === 1;
        if (dbOk) {
          await ensureDatabaseSchema(env.DB);
          schemaOk = true;
        }
      } catch {
        dbOk = false;
        schemaOk = false;
      }
      try {
        await env.BUCKET.list({ prefix: 'health-check/' });
        bucketOk = true;
      } catch {
        bucketOk = false;
      }
      try {
        if (env.KV) {
          await env.KV.get('health:ping');
          kvOk = true;
        }
      } catch {
        kvOk = false;
      }
      return withCorsHeaders(
        jsonResponse(
          {
            ok: dbOk && schemaOk && bucketOk,
            instanceCode: env.SCHOOL_INSTANCE_CODE || 'AL_MUMAYIZEEN_01',
            bindings: { DB: dbOk, BUCKET: bucketOk, KV: kvOk },
            schemaReady: schemaOk,
            webPushConfigured: Boolean(env.VAPID_PUBLIC_KEY?.trim() && env.VAPID_PRIVATE_KEY?.trim()),
          },
          dbOk && schemaOk && bucketOk ? 200 : 503
        ),
        allowedOrigin
      );
    }

    try {
      await ensureDatabaseSchema(env.DB);
      const user = await authenticateRequest(request, env);
      const allowedWhileMustChange = new Set([
        '/api/auth/me',
        '/api/auth/change-password',
        '/api/auth/logout',
        '/api/auth/bootstrap-status',
        '/api/auth/bootstrap-admin',
        '/api/auth/login',
        '/api/auth/verify-reset-code',
        '/api/auth/request-password-reset',
      ]);
      if (user && user.mustChangePassword === 1 && !allowedWhileMustChange.has(url.pathname)) {
        return withCorsHeaders(
          errorResponse(
            'يجب تعيين كلمة مرور جديدة قبل متابعة استخدام النظام',
            'Password change required before accessing resources',
            403
          ),
          allowedOrigin
        );
      }

      const ctx = { env, user, execCtx };

      const handlers = [
        handleAuthRoutes,
        handleSchoolRoutes,
        handleStudentRoutes,
        handleStaffRoutes,
        handleAcademicRoutes,
        handleFinanceRoutes,
        handleCommunicationRoutes,
        handleOperationRoutes,
        handlePwaRoutes,
      ];

      for (const handler of handlers) {
        const res = await handler(request, url, ctx);
        if (res) return withCorsHeaders(res, allowedOrigin);
      }

      return withCorsHeaders(
        errorResponse('المسار المطلوب غير موجود', 'API endpoint not found', 404),
        allowedOrigin
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('Worker Error:', msg);
      return withCorsHeaders(
        errorResponse('حدث خطأ داخلي في الخادم', 'Internal server error', 500),
        allowedOrigin
      );
    }
  },

  async scheduled(_event: unknown, env: WorkerEnv): Promise<void> {
    await ensureDatabaseSchema(env.DB);
    const snap = await runBackupSnapshot(env, 'scheduled_daily', 'النظام التلقائي اليومي');
    await writeAuditLog(env.DB, {
      userId: null,
      userName: 'النظام التلقائي اليومي',
      userRole: 'system',
      action: 'SCHEDULED_DAILY_BACKUP',
      entityType: 'backups',
      entityId: snap.id,
      newValue: snap,
    });
  },
};
