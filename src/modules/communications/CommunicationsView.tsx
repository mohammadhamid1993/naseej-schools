import React, { useCallback, useEffect, useState } from 'react';
import { ROLE_LABELS } from '../../../shared/i18n';
import { hasPermission } from '../../../shared/permissions';
import type { AdminMessage, Announcement, AuthUser, GradeLevel, Section, Stage } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, fetchProtectedBlobUrl, uploadFileToR2 } from '../../lib/api';
import { Badge, EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

interface ReadsResponse {
  announcement: { id: number; title: string; targetRole: string | null };
  readers: Array<{ userId: number; fullName: string; role: AuthUser['role']; phone: string; readAt: string }>;
  unread: Array<{ userId: number; fullName: string; role: AuthUser['role']; phone: string }>;
}

export function CommunicationsView() {
  const { user, activeYearId, refreshNotificationsCount, showToast } = useApp();
  const canAnnounce = user ? hasPermission(user.role, 'communications.post_announcement') : false;
  const canMessage = user ? hasPermission(user.role, 'communications.send_admin_message') : false;

  const [tab, setTab] = useState<'announcements' | 'messages'>('announcements');
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAddAnn, setShowAddAnn] = useState(false);
  const [annForm, setAnnForm] = useState({
    title: '',
    body: '',
    targetRole: 'all',
    targetStageId: '',
    targetGradeId: '',
    targetSectionId: '',
    attachmentUrl: '',
    attachmentName: '',
  });

  const [showAddMsg, setShowAddMsg] = useState(false);
  const [msgForm, setMsgForm] = useState({ recipientUserId: 0, subject: '', body: '' });

  const [readsModal, setReadsModal] = useState<ReadsResponse | null>(null);
  const [readsTab, setReadsTab] = useState<'readers' | 'unread'>('readers');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, mRes] = await Promise.all([
        apiFetch<{ announcements: Announcement[] }>(`/api/announcements?academicYearId=${activeYearId}`),
        apiFetch<{ messages: AdminMessage[] }>('/api/messages'),
      ]);
      setAnnouncements(aRes.announcements);
      setMessages(mRes.messages);

      if (canAnnounce) {
        const str = await apiFetch<{ stages: Stage[]; grades: GradeLevel[]; sections: Section[] }>(
          `/api/structure?academicYearId=${activeYearId}`
        );
        setStages(str.stages);
        setGrades(str.grades);
        setSections(str.sections);
      }
      if (canMessage) {
        const uRes = await apiFetch<{ users: AuthUser[] }>('/api/users');
        setUsersList(uRes.users);
        if (uRes.users.length > 0 && !msgForm.recipientUserId) {
          setMsgForm((p) => ({ ...p, recipientUserId: uRes.users[0].id }));
        }
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل التواصل');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canAnnounce, canMessage, msgForm.recipientUserId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleUploadAttachment(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFileToR2(file, { category: 'announcement_attachment' });
      setAnnForm((p) => ({ ...p, attachmentUrl: res.url, attachmentName: res.name }));
      showToast('success', 'تم إرفاق الملف');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل رفع الملف');
    }
  }

  async function handlePostAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          academicYearId: activeYearId,
          title: annForm.title,
          body: annForm.body,
          targetRole: annForm.targetRole,
          targetStageId: annForm.targetStageId ? Number(annForm.targetStageId) : null,
          targetGradeId: annForm.targetGradeId ? Number(annForm.targetGradeId) : null,
          targetSectionId: annForm.targetSectionId ? Number(annForm.targetSectionId) : null,
          attachmentUrl: annForm.attachmentUrl || null,
          attachmentName: annForm.attachmentName || null,
        }),
      });
      setShowAddAnn(false);
      setAnnForm({
        title: '',
        body: '',
        targetRole: 'all',
        targetStageId: '',
        targetGradeId: '',
        targetSectionId: '',
        attachmentUrl: '',
        attachmentName: '',
      });
      await loadAll();
      showToast('success', 'تم نشر الإعلان وإرسال الإشعارات');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل نشر الإعلان');
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify(msgForm),
      });
      setShowAddMsg(false);
      setMsgForm((p) => ({ ...p, subject: '', body: '' }));
      await loadAll();
      showToast('success', 'تم إرسال الرسالة الإدارية');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل إرسال الرسالة');
    }
  }

  async function openAttachment(url: string, name?: string | null) {
    const blobUrl = await fetchProtectedBlobUrl(url);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = name || 'attachment';
    a.click();
  }

  async function handleAcknowledgeRead(annId: number) {
    try {
      await apiFetch(`/api/announcements/${annId}/read`, { method: 'POST' });
      setAnnouncements((prev) =>
        prev.map((item) =>
          item.id === annId
            ? {
                ...item,
                isReadByMe: 1,
                readCount: item.isReadByMe ? item.readCount : (item.readCount ?? 0) + 1,
              }
            : item
        )
      );
      await refreshNotificationsCount();
      showToast('success', 'تم تسجيل اطلاعك على الإعلان');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تسجيل الاطلاع');
    }
  }

  async function openReadsInspector(annId: number) {
    try {
      const res = await apiFetch<ReadsResponse>(`/api/announcements/${annId}/reads`);
      setReadsTab('readers');
      setReadsModal(res);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر جلب سجل القراءة');
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="الإعلانات والرسائل الإدارية"
        subtitle="الإعلانات المدرسية المخصصة والرسائل الرسمية من الإدارة إلى المستخدمين (داخل التطبيق فقط)"
        action={
          <div className="flex items-center gap-2">
            {canAnnounce && (
              <button
                type="button"
                onClick={() => setShowAddAnn(true)}
                className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
              >
                نشر إعلان
              </button>
            )}
            {canMessage && (
              <button
                type="button"
                onClick={() => setShowAddMsg(true)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                رسالة إدارية لمستخدم
              </button>
            )}
          </div>
        }
      />

      <div className="shrink-0 flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full w-fit shadow-xs">
        <button
          type="button"
          onClick={() => setTab('announcements')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
            tab === 'announcements'
              ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
              : 'text-slate-500'
          }`}
        >
          الإعلانات المدرسية
        </button>
        <button
          type="button"
          onClick={() => setTab('messages')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
            tab === 'messages'
              ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
              : 'text-slate-500'
          }`}
        >
          الرسائل الإدارية
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : tab === 'announcements' ? (
        announcements.length === 0 ? (
          <EmptyState title="لا توجد إعلانات منشورة" />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-3.5 content-start pe-1">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold">{a.title}</h3>
                  <span className="text-xs text-slate-400 tabular-nums">{a.createdAt.slice(0, 16)}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {a.body}
                </p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    بواسطة: {a.createdByName} · الفئة:{' '}
                    {a.targetRole && a.targetRole !== 'all'
                      ? ROLE_LABELS[a.targetRole]?.ar ?? a.targetRole
                      : 'الجميع'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {a.attachmentUrl && (
                      <button
                        type="button"
                        onClick={() => openAttachment(a.attachmentUrl!, a.attachmentName)}
                        className="text-teal-800 dark:text-teal-400 hover:underline font-semibold"
                      >
                        {a.attachmentName || 'المرفق'}
                      </button>
                    )}

                    {canAnnounce && typeof a.readCount === 'number' && (
                      <button
                        type="button"
                        onClick={() => openReadsInspector(a.id)}
                        className="px-2.5 py-1 rounded-full bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200 dark:border-slate-700 text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      >
                        قرأه {a.readCount} / {a.targetCount ?? a.readCount}
                      </button>
                    )}

                    {a.isReadByMe ? (
                      <Badge tone="green">تم الاطلاع</Badge>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeRead(a.id)}
                        className="px-3 py-1 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-[11px] font-bold"
                      >
                        تأكيد الاطلاع
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : messages.length === 0 ? (
        <EmptyState title="لا توجد رسائل إدارية" />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-3.5 content-start pe-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 space-y-2 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm">{m.subject}</div>
                <span className="text-xs text-slate-400 tabular-nums">{m.createdAt.slice(0, 16)}</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{m.body}</p>
              <div className="text-xs text-slate-500">
                من: {m.senderName} → إلى: {m.recipientName}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={showAddAnn} onClose={() => setShowAddAnn(false)} title="نشر إعلان مدرسي">
        <form onSubmit={handlePostAnnouncement} className="space-y-4">
          <input
            type="text"
            required
            placeholder="عنوان الإعلان *"
            value={annForm.title}
            onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <textarea
            rows={4}
            required
            placeholder="نص الإعلان *"
            value={annForm.body}
            onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={annForm.targetRole}
              onChange={(e) => setAnnForm({ ...annForm, targetRole: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="all">جميع المستخدمين</option>
              <option value="parent">أولياء الأمور</option>
              <option value="student">الطلاب</option>
              <option value="teacher">المدرسون</option>
            </select>
            <select
              value={annForm.targetStageId}
              onChange={(e) => setAnnForm({ ...annForm, targetStageId: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="">كل المراحل</option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nameAr}
                </option>
              ))}
            </select>
            <select
              value={annForm.targetGradeId}
              onChange={(e) => setAnnForm({ ...annForm, targetGradeId: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="">كل الصفوف</option>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameAr}
                </option>
              ))}
            </select>
            <select
              value={annForm.targetSectionId}
              onChange={(e) => setAnnForm({ ...annForm, targetSectionId: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="">كل الشعب</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.gradeNameAr} - {s.name}
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs cursor-pointer">
            <span>{annForm.attachmentName || 'إرفاق صورة أو ملف (R2)'}</span>
            <input type="file" className="hidden" onChange={handleUploadAttachment} />
          </label>
          <button type="submit" className="w-full py-2.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-sm font-semibold">
            نشر الإعلان
          </button>
        </form>
      </Modal>

      <Modal open={showAddMsg} onClose={() => setShowAddMsg(false)} title="إرسال رسالة إدارية رسمية">
        <form onSubmit={handleSendMessage} className="space-y-4">
          <select
            value={msgForm.recipientUserId}
            onChange={(e) => setMsgForm({ ...msgForm, recipientUserId: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {usersList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({ROLE_LABELS[u.role].ar} · {u.phone})
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="موضوع الرسالة *"
            value={msgForm.subject}
            onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <textarea
            rows={4}
            required
            placeholder="نص الرسالة الإدارية *"
            value={msgForm.body}
            onChange={(e) => setMsgForm({ ...msgForm, body: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-sm font-semibold">
            إرسال الرسالة
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(readsModal)}
        onClose={() => setReadsModal(null)}
        title={`سجل القراءة · ${readsModal?.announcement.title ?? ''}`}
      >
        {readsModal && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReadsTab('readers')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  readsTab === 'readers'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                    : 'bg-[#F7F7F5] dark:bg-[#111216] text-slate-600 dark:text-slate-300'
                }`}
              >
                تم الاطلاع ({readsModal.readers.length})
              </button>
              <button
                type="button"
                onClick={() => setReadsTab('unread')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  readsTab === 'unread'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                    : 'bg-[#F7F7F5] dark:bg-[#111216] text-slate-600 dark:text-slate-300'
                }`}
              >
                لم يقرأ بعد ({readsModal.unread.length})
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-2xl text-xs">
              {readsTab === 'readers' ? (
                readsModal.readers.length === 0 ? (
                  <div className="p-6 text-center text-slate-400">لم يقرأ أحد الإعلان بعد</div>
                ) : (
                  readsModal.readers.map((r) => (
                    <div key={r.userId} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">{r.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {ROLE_LABELS[r.role]?.ar ?? r.role} · <span className="tabular-nums">{r.phone}</span>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">{r.readAt.slice(0, 16)}</span>
                    </div>
                  ))
                )
              ) : readsModal.unread.length === 0 ? (
                <div className="p-6 text-center text-slate-400">جميع المستهدفين اطلعوا على الإعلان</div>
              ) : (
                readsModal.unread.map((u) => (
                  <div key={u.userId} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{u.fullName}</div>
                      <div className="text-[11px] text-slate-500">
                        {ROLE_LABELS[u.role]?.ar ?? u.role} · <span className="tabular-nums">{u.phone}</span>
                      </div>
                    </div>
                    <Badge tone="amber">بانتظار القراءة</Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
