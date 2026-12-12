import { authenticateRequest } from './lib/auth';
import { writeAuditLog } from './lib/audit';
import { handleAcademicRoutes } from './routes/academics';
import { handleAuthRoutes } from './routes/auth';
import { handleCommunicationRoutes } from './routes/communications';
import { handleFinanceRoutes } from './routes/finance';
import { handleOperationRoutes, runBackupSnapshot } from './routes/operations';
import { handleSchoolRoutes } from './routes/school';
import { handleStaffRoutes } from './routes/staff';
import { handleStudentRoutes } from './routes/students';
import { errorResponse, type WorkerEnv } from './types';

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204 });
    }

    try {
      const user = await authenticateRequest(request, env);
      const allowedWhileMustChange = new Set([
        '/api/auth/me',
        '/api/auth/change-password',
        '/api/auth/logout',
        '/api/auth/bootstrap-status',
        '/api/auth/login',
        '/api/auth/verify-reset-code',
      ]);
      if (user && user.mustChangePassword === 1 && !allowedWhileMustChange.has(url.pathname)) {
        return errorResponse(
          'يجب تعيين كلمة مرور جديدة قبل متابعة استخدام النظام',
          'Password change required before accessing resources',
          403
        );
      }

      const ctx = { env, user };

      const handlers = [
        handleAuthRoutes,
        handleSchoolRoutes,
        handleStudentRoutes,
        handleStaffRoutes,
        handleAcademicRoutes,
        handleFinanceRoutes,
        handleCommunicationRoutes,
        handleOperationRoutes,
      ];

      for (const handler of handlers) {
        const res = await handler(request, url, ctx);
        if (res) return res;
      }

      return errorResponse('المسار المطلوب غير موجود', 'API endpoint not found', 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('Worker Error:', msg);
      return errorResponse('حدث خطأ داخلي في الخادم', 'Internal server error', 500);
    }
  },

  async scheduled(_event: unknown, env: WorkerEnv): Promise<void> {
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
