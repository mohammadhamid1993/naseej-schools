import React, { useCallback, useEffect, useState } from 'react';
import { ROLE_LABELS } from '../../../shared/i18n';
import { hasPermission } from '../../../shared/permissions';
import type {
  AuditLogEntry,
  AuthUser,
  BackupSnapshot,
  PasswordResetRequest,
  UserRole,
} from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, getAuthToken } from '../../lib/api';
import { Badge, EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

function buildWhatsAppWebUrl(phone: string, message: string): string {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('07') && digits.length >= 10) {
    digits = `964${digits.slice(1)}`;
  } else if (digits.startsWith('7') && digits.length === 10) {
    digits = `964${digits}`;
  } else if (digits.startsWith('0')) {
    digits = `964${digits.slice(1)}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

const RESET_STATUS_LABELS: Record<PasswordResetRequest['status'], string> = {
  pending: 'بانتظار الإدارة',
  issued: 'تم توليد الرمز',
  completed: 'مكتمل (تم التغيير)',
  rejected: 'مرفوض',
};

const WA_STATUS_LABELS: Record<PasswordResetRequest['whatsappStatus'], string> = {
  not_sent: 'لم يُجهز بعد',
  manual_ready: 'جاهز للإرسال عبر واتساب',
  whatsapp_opened: 'تم فتح واتساب للإرسال',
};

export function SecurityAdminView() {
  const { user, showToast } = useApp();
  const canUsers = user ? hasPermission(user.role, 'users.manage_accounts') : false;
  const canResets = user ? hasPermission(user.role, 'password_reset.handle') : false;
  const canAudit = user ? hasPermission(user.role, 'audit.view') : false;
  const canBackup = user ? hasPermission(user.role, 'backup.manage') : false;

  const [tab, setTab] = useState<'users' | 'resets' | 'audit' | 'backups'>(
    canUsers ? 'users' : canResets ? 'resets' : canAudit ? 'audit' : 'backups'
  );
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [resets, setResets] = useState<PasswordResetRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAddUser, setShowAddUser] = useState(false);
  const [userForm, setUserForm] = useState({
    fullName: '',
    phone: '',
    role: 'teacher' as UserRole,
    password: '',
  });

  const [issuedPinInfo, setIssuedPinInfo] = useState<{
    requestId: number;
    oneTimePin: string;
    recipientPhone: string;
    whatsappTargetPhone: string;
    parentName: string | null;
    userName: string | null;
    whatsappMessage: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      if (canUsers) {
        const u = await apiFetch<{ users: AuthUser[] }>('/api/users');
        setUsersList(u.users);
      }
      if (canResets) {
        const r = await apiFetch<{ requests: PasswordResetRequest[] }>('/api/password-resets');
        setResets(r.requests);
      }
      if (canAudit) {
        const a = await apiFetch<{ logs: AuditLogEntry[] }>('/api/audit-logs');
        setAuditLogs(a.logs);
      }
      if (canBackup) {
        const b = await apiFetch<{ backups: BackupSnapshot[] }>('/api/backups');
        setBackups(b.backups);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل بيانات الأمان');
    } finally {
      setLoading(false);
    }
  }, [canAudit, canBackup, canResets, canUsers, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(userForm) });
      setShowAddUser(false);
      setUserForm({ fullName: '', phone: '', role: 'teacher', password: '' });
      await loadAll();
      showToast('success', 'تم إنشاء الحساب بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل إنشاء الحساب');
    }
  }

  async function handleToggleUser(u: AuthUser) {
    try {
      await apiFetch(`/api/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: u.isActive !== 1 }),
      });
      await loadAll();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل التحديث');
    }
  }

  async function handleIssueResetPin(reqId: number) {
    try {
      const res = await apiFetch<{
        oneTimePin: string;
        recipientPhone: string;
        whatsappTargetPhone: string;
        parentName: string | null;
        userName: string | null;
        whatsappMessage: string;
        whatsappUrl: string;
      }>(`/api/password-resets/${reqId}/issue`, { method: 'POST' });

      setIssuedPinInfo({
        requestId: reqId,
        oneTimePin: res.oneTimePin,
        recipientPhone: res.recipientPhone,
        whatsappTargetPhone: res.whatsappTargetPhone,
        parentName: res.parentName,
        userName: res.userName,
        whatsappMessage: res.whatsappMessage,
      });
      await loadAll();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر إصدار الرمز');
    }
  }

  async function handleRejectReset(reqId: number) {
    try {
      await apiFetch(`/api/password-resets/${reqId}/reject`, { method: 'POST' });
      await loadAll();
      showToast('success', 'تم رفض الطلب');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر رفض الطلب');
    }
  }

  function handleMarkWhatsAppOpened(reqId: number) {
    apiFetch(`/api/password-resets/${reqId}/whatsapp-opened`, { method: 'POST' })
      .then(() => loadAll())
      .catch(() => {});
  }

  async function handleCreateBackup() {
    try {
      await apiFetch('/api/backups/create', { method: 'POST' });
      await loadAll();
      showToast('success', 'تم إنشاء نسخة احتياطية كاملة (قاعدة البيانات D1 + ملفات R2)');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل النسخ الاحتياطي');
    }
  }

  async function handleVerifyBackup(id: number) {
    const res = await apiFetch<{ valid: boolean; expected?: string }>('/api/backups/verify', {
      method: 'POST',
      body: JSON.stringify({ backupId: id }),
    });
    showToast(
      res.valid ? 'success' : 'error',
      res.valid ? 'تم التحقق: النسخة الاحتياطية سليمة 100% (SHA-256 Verified)' : 'تنبيه: فشل التحقق من السلامة'
    );
  }

  async function handleDownloadBackup(id: number) {
    const res = await fetch(`/api/backups/${id}/download`, {
      headers: { Authorization: `Bearer ${getAuthToken() ?? ''}` },
    });
    if (!res.ok) {
      showToast('error', 'فشل تحميل النسخة الاحتياطية');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `naseej-backup-${id}.json`;
    a.click();
  }

  async function handleRestoreBackup(id: number) {
    try {
      await apiFetch('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ backupId: id, confirmRestore: true }),
      });
      await loadAll();
      showToast('success', 'تمت استعادة البيانات والملفات من النسخة الاحتياطية بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشلت الاستعادة');
    }
  }

  const activeWhatsAppHref = issuedPinInfo
    ? buildWhatsAppWebUrl(issuedPinInfo.whatsappTargetPhone, issuedPinInfo.whatsappMessage)
    : '';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="الحسابات والأمان وسجل العمليات والنسخ الاحتياطي"
        subtitle="إدارة الحسابات بالأدوار الستة الثابتة، إصدار رموز استعادة كلمة المرور وإرسالها يدوياً عبر واتساب، سجل العمليات، والنسخ الاحتياطي (D1 + R2)"
        action={
          <div className="flex items-center gap-2">
            {canUsers && tab === 'users' && (
              <button
                type="button"
                onClick={() => setShowAddUser(true)}
                className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
              >
                إنشاء حساب مستخدم
              </button>
            )}
            {canBackup && tab === 'backups' && (
              <button
                type="button"
                onClick={handleCreateBackup}
                className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
              >
                إنشاء نسخة احتياطية يدوية الآن
              </button>
            )}
          </div>
        }
      />

      <div className="shrink-0 flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full w-fit shadow-xs">
        {canUsers && (
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'users'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            الحسابات والصلاحيات
          </button>
        )}
        {canResets && (
          <button
            type="button"
            onClick={() => setTab('resets')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'resets'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            طلبات استعادة كلمة المرور
          </button>
        )}
        {canAudit && (
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'audit'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            سجل العمليات (Audit Log)
          </button>
        )}
        {canBackup && (
          <button
            type="button"
            onClick={() => setTab('backups')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'backups'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            النسخ الاحتياطي والاستعادة
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : tab === 'users' ? (
        <>
          <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">الاسم الكامل</th>
                  <th className="text-start py-3 px-4">رقم الهاتف</th>
                  <th className="text-start py-3 px-4">الدور (ثابت)</th>
                  <th className="text-start py-3 px-4">الحالة</th>
                  <th className="text-end py-3 px-4">تفعيل / تعطيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-semibold">{u.fullName}</td>
                    <td className="py-3 px-4 tabular-nums">{u.phone}</td>
                    <td className="py-3 px-4">{ROLE_LABELS[u.role].ar}</td>
                    <td className="py-3 px-4">{u.isActive ? 'فعال' : 'معطل'}</td>
                    <td className="py-3 px-4 text-end">
                      {u.id !== user?.id && user?.role !== 'accountant' && (
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u)}
                          className="text-teal-800 dark:text-teal-400 hover:underline font-medium"
                        >
                          {u.isActive ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
            {usersList.map((u) => (
              <div
                key={u.id}
                className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">{u.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {ROLE_LABELS[u.role].ar} · <span className="tabular-nums">{u.phone}</span>
                    </div>
                  </div>
                  <Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'فعال' : 'معطل'}</Badge>
                </div>
                {u.id !== user?.id && user?.role !== 'accountant' && (
                  <div className="flex justify-end pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleToggleUser(u)}
                      className="min-h-[36px] px-3.5 rounded-full border border-slate-200 dark:border-slate-700 font-semibold text-teal-800 dark:text-teal-400"
                    >
                      {u.isActive ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ) : tab === 'resets' ? (
        resets.length === 0 ? (
          <EmptyState title="لا توجد طلبات استعادة كلمة مرور حالياً" />
        ) : (
          <>
            <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-auto shadow-xs">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-start py-3 px-4">هاتف الحساب</th>
                    <th className="text-start py-3 px-4">صاحب الحساب / ولي الأمر</th>
                    <th className="text-start py-3 px-4">الملاحظة</th>
                    <th className="text-start py-3 px-4">حالة الطلب</th>
                    <th className="text-start py-3 px-4">الإرسال عبر واتساب</th>
                    <th className="text-end py-3 px-4">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {resets.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 tabular-nums font-semibold">{r.phone}</td>
                      <td className="py-3 px-4">
                        <div>{r.userName || 'غير مسجل'}</div>
                        {r.parentPhone && (
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            ولي الأمر: {r.parentName} · {r.parentPhone}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{r.notes || '—'}</td>
                      <td className="py-3 px-4">{RESET_STATUS_LABELS[r.status] || r.status}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {WA_STATUS_LABELS[r.whatsappStatus] || r.whatsappStatus}
                      </td>
                      <td className="py-3 px-4 text-end">
                        <div className="inline-flex items-center gap-2">
                          {(r.status === 'pending' || r.status === 'issued') && r.userId && (
                            <button
                              type="button"
                              onClick={() => handleIssueResetPin(r.id)}
                              className="px-3.5 py-1.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
                            >
                              {r.status === 'issued' ? 'إعادة توليد رمز + واتساب' : 'توليد رمز مؤقت'}
                            </button>
                          )}
                          {r.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleRejectReset(r.id)}
                              className="px-3 py-1.5 rounded-full border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs font-semibold"
                            >
                              رفض
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
              {resets.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-2 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold">{r.userName || 'غير مسجل'}</div>
                      <div className="text-[11px] tabular-nums text-slate-500">{r.phone}</div>
                    </div>
                    <Badge tone={r.status === 'completed' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>
                      {RESET_STATUS_LABELS[r.status] || r.status}
                    </Badge>
                  </div>
                  {r.parentPhone && (
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      ولي الأمر: {r.parentName} · {r.parentPhone}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">{WA_STATUS_LABELS[r.whatsappStatus] || r.whatsappStatus}</div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {(r.status === 'pending' || r.status === 'issued') && r.userId && (
                      <button
                        type="button"
                        onClick={() => handleIssueResetPin(r.id)}
                        className="min-h-[38px] px-3.5 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold"
                      >
                        {r.status === 'issued' ? 'إعادة توليد رمز + واتساب' : 'توليد رمز مؤقت'}
                      </button>
                    )}
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleRejectReset(r.id)}
                        className="min-h-[38px] px-3.5 rounded-full border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs font-semibold"
                      >
                        رفض
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )
      ) : tab === 'audit' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5">
          <div className="shrink-0 p-3 rounded-[22px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 shadow-xs">
            سجل العمليات محمي وغير قابل للحذف أو التعديل من أي مستخدم بما في ذلك مدير المدرسة.
          </div>
          <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">الوقت</th>
                  <th className="text-start py-3 px-4">المستخدم والدور</th>
                  <th className="text-start py-3 px-4">العملية</th>
                  <th className="text-start py-3 px-4">البيانات المتأثرة</th>
                  <th className="text-start py-3 px-4">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 tabular-nums text-slate-500">{log.createdAt}</td>
                    <td className="py-2.5 px-4 font-medium">
                      {log.userName} ({log.userRole})
                    </td>
                    <td className="py-2.5 px-4 font-mono">{log.action}</td>
                    <td className="py-2.5 px-4">
                      {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                    </td>
                    <td className="py-2.5 px-4 max-w-xs truncate text-slate-500">
                      {log.newValue || log.previousValue || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-[18px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold">{log.action}</span>
                  <span className="text-[11px] tabular-nums text-slate-400">{log.createdAt}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {log.userName} ({log.userRole}) · {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : backups.length === 0 ? (
        <EmptyState
          title="لا توجد نسخ احتياطية محفوظة بعد"
          description="يعمل النسخ التلقائي يومياً عبر Cloudflare Cron Trigger، ويمكنك إنشاء نسخة يدوية الآن."
        />
      ) : (
        <>
          <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">التاريخ</th>
                  <th className="text-start py-3 px-4">النوع والحماية</th>
                  <th className="text-end py-3 px-4">السجلات</th>
                  <th className="text-end py-3 px-4">ملفات R2</th>
                  <th className="text-end py-3 px-4">الحجم</th>
                  <th className="text-end py-3 px-4">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {backups.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 tabular-nums">{b.createdAt}</td>
                    <td className="py-3 px-4">
                      {b.backupType === 'manual' ? 'يدوية' : 'تلقائية يومية'}
                      {b.isEncrypted === 1 ? ' · مشفرة AES-256' : ''}
                    </td>
                    <td className="py-3 px-4 text-end tabular-nums">{b.recordsCount}</td>
                    <td className="py-3 px-4 text-end tabular-nums">{b.r2ObjectsCount}</td>
                    <td className="py-3 px-4 text-end tabular-nums">{Math.round(b.sizeBytes / 1024)} KB</td>
                    <td className="py-3 px-4 text-end">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => handleVerifyBackup(b.id)}
                          className="text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          فحص السلامة
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadBackup(b.id)}
                          className="text-teal-800 dark:text-teal-400 hover:underline"
                        >
                          تنزيل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRestoreBackup(b.id)}
                          className="text-rose-700 dark:text-rose-400 hover:underline"
                        >
                          استعادة
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
            {backups.map((b) => (
              <div
                key={b.id}
                className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {b.backupType === 'manual' ? 'نسخة يدوية' : 'نسخة تلقائية'}
                    {b.isEncrypted === 1 ? ' · AES-256' : ''}
                  </span>
                  <span className="tabular-nums text-[11px] text-slate-400">{b.createdAt}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{b.recordsCount} سجل · {b.r2ObjectsCount} ملف</span>
                  <span>{Math.round(b.sizeBytes / 1024)} KB</span>
                </div>
                <div className="flex items-center justify-end gap-3 pt-1 border-t border-slate-100 dark:border-slate-800 font-semibold">
                  <button type="button" onClick={() => handleVerifyBackup(b.id)} className="text-emerald-700 dark:text-emerald-400">
                    فحص
                  </button>
                  <button type="button" onClick={() => handleDownloadBackup(b.id)} className="text-teal-800 dark:text-teal-400">
                    تنزيل
                  </button>
                  <button type="button" onClick={() => handleRestoreBackup(b.id)} className="text-rose-700 dark:text-rose-400">
                    استعادة
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create User Modal */}
      <Modal open={showAddUser} onClose={() => setShowAddUser(false)} title="إنشاء حساب مستخدم جديد">
        <form onSubmit={handleCreateUser} className="space-y-4">
          <input
            type="text"
            required
            placeholder="الاسم الكامل *"
            value={userForm.fullName}
            onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <input
            type="tel"
            required
            dir="ltr"
            placeholder="رقم الهاتف *"
            value={userForm.phone}
            onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
          />
          <select
            value={userForm.role}
            onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {user?.role === 'principal' && <option value="principal">مدير المدرسة</option>}
            {user?.role !== 'accountant' && (
              <>
                <option value="vice_admin">المعاون الإداري</option>
                <option value="accountant">المحاسب</option>
                <option value="teacher">المدرس</option>
              </>
            )}
            <option value="student">الطالب</option>
            <option value="parent">ولي أمر الطالب</option>
          </select>
          <input
            type="password"
            required
            minLength={6}
            placeholder="كلمة مرور أولية (سيُطلب تغييرها عند الدخول)"
            value={userForm.password}
            onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold">
            إنشاء الحساب
          </button>
        </form>
      </Modal>

      {/* Issued OTP + Manual WhatsApp Dispatch Modal */}
      <Modal
        open={Boolean(issuedPinInfo)}
        onClose={() => setIssuedPinInfo(null)}
        title="إرسال رمز استعادة كلمة المرور عبر واتساب"
      >
        {issuedPinInfo && (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
              <div className="text-xs text-slate-500">
                الرمز المؤقت لمرة واحدة للحساب: <strong>{issuedPinInfo.userName || issuedPinInfo.recipientPhone}</strong>
              </div>
              <div className="text-3xl font-mono font-bold tracking-widest text-teal-800 dark:text-teal-400 tabular-nums">
                {issuedPinInfo.oneTimePin}
              </div>
              <div className="text-[11px] text-slate-500">صالح لمدة 24 ساعة ويُطلب تغيير كلمة المرور فور التحقق</div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                رقم واتساب ولي الأمر / المستلم {issuedPinInfo.parentName ? `(${issuedPinInfo.parentName})` : ''}
              </label>
              <input
                type="tel"
                dir="ltr"
                value={issuedPinInfo.whatsappTargetPhone}
                onChange={(e) =>
                  setIssuedPinInfo((prev) => (prev ? { ...prev, whatsappTargetPhone: e.target.value } : prev))
                }
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">نص الرسالة الجاهزة للإرسال</label>
              <textarea
                rows={4}
                value={issuedPinInfo.whatsappMessage}
                onChange={(e) =>
                  setIssuedPinInfo((prev) => (prev ? { ...prev, whatsappMessage: e.target.value } : prev))
                }
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs leading-relaxed"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              {activeWhatsAppHref ? (
                <a
                  href={activeWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleMarkWhatsAppOpened(issuedPinInfo.requestId)}
                  className="flex-1 py-2.5 px-4 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center"
                >
                  إرسال عبر واتساب
                </a>
              ) : (
                <span className="flex-1 py-2.5 px-4 rounded-full bg-slate-200 text-slate-500 text-xs text-center">
                  أدخل رقم هاتف صالح لفتح واتساب
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(issuedPinInfo.whatsappMessage);
                  showToast('success', 'تم نسخ الرسالة والرمز');
                }}
                className="py-2.5 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                نسخ الرسالة
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
