import React, { useCallback, useEffect, useState } from 'react';
import { FileDown, Mail, Plus, Upload } from 'lucide-react';
import { ROLE_LABELS } from '../../../shared/i18n';
import { hasPermission } from '../../../shared/permissions';
import type { AdminMessage, Announcement, AuthUser, GradeLevel, Section, Stage } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, fetchProtectedBlobUrl, uploadFileToR2 } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function CommunicationsView() {
  const { user, activeYearId, showToast } = useApp();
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

  return (
    <div className="space-y-6">
      <SectionHeader
        title="الإعلانات والرسائل الإدارية"
        subtitle="الإعلانات المدرسية المخصصة والرسائل الرسمية من الإدارة إلى المستخدمين (داخل التطبيق فقط)"
        action={
          <div className="flex items-center gap-2">
            {canAnnounce && (
              <button
                type="button"
                onClick={() => setShowAddAnn(true)}
                className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>نشر إعلان</span>
              </button>
            )}
            {canMessage && (
              <button
                type="button"
                onClick={() => setShowAddMsg(true)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>رسالة إدارية لمستخدم</span>
              </button>
            )}
          </div>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full w-fit shadow-xs">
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
          <div className="space-y-4">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold">{a.title}</h3>
                  <span className="text-xs text-slate-400 tabular-nums">{a.createdAt.slice(0, 16)}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {a.body}
                </p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    بواسطة: {a.createdByName} · الفئة:{' '}
                    {a.targetRole && a.targetRole !== 'all'
                      ? ROLE_LABELS[a.targetRole]?.ar ?? a.targetRole
                      : 'الجميع'}
                  </span>
                  {a.attachmentUrl && (
                    <button
                      type="button"
                      onClick={() => openAttachment(a.attachmentUrl!, a.attachmentName)}
                      className="text-teal-800 dark:text-teal-400 hover:underline flex items-center gap-1"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>{a.attachmentName || 'المرفق'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : messages.length === 0 ? (
        <EmptyState title="لا توجد رسائل إدارية" />
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 space-y-2 shadow-xs"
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
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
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
    </div>
  );
}
