import React, { useCallback, useEffect, useState } from 'react';
import { hasPermission } from '../../../shared/permissions';
import type { Homework, Section, Subject } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, fetchProtectedBlobUrl, uploadFileToR2 } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function HomeworkView() {
  const { user, activeYearId, showToast } = useApp();
  const canManage = user ? hasPermission(user.role, 'homework.manage') : false;

  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    sectionId: 0,
    subjectId: 0,
    title: '',
    details: '',
    dueDate: new Date().toISOString().slice(0, 10),
    attachmentUrl: '',
    attachmentName: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [hwRes, strRes] = await Promise.all([
        apiFetch<{ homeworks: Homework[] }>(`/api/homeworks?academicYearId=${activeYearId}`),
        apiFetch<{ sections: Section[]; subjects: Subject[] }>(`/api/structure?academicYearId=${activeYearId}`),
      ]);
      setHomeworks(hwRes.homeworks);
      setSections(strRes.sections);
      setSubjects(strRes.subjects);
      if (strRes.sections.length > 0 && !form.sectionId) {
        const sec = strRes.sections[0];
        const sub = strRes.subjects.find((s) => s.gradeId === sec.gradeId);
        setForm((p) => ({ ...p, sectionId: sec.id, subjectId: sub?.id ?? strRes.subjects[0]?.id ?? 0 }));
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل الواجبات');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, form.sectionId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFileToR2(file, { category: 'homework_attachment' });
      setForm((p) => ({ ...p, attachmentUrl: res.url, attachmentName: res.name }));
      showToast('success', 'تم إرفاق الملف بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل رفع الملف');
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/homeworks', {
        method: 'POST',
        body: JSON.stringify({ ...form, academicYearId: activeYearId }),
      });
      setShowAdd(false);
      setForm((p) => ({ ...p, title: '', details: '', attachmentUrl: '', attachmentName: '' }));
      await loadAll();
      showToast('success', 'تم نشر الواجب وإشعار الطلاب وأولياء الأمور');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل نشر الواجب');
    }
  }

  async function openAttachment(url: string, name?: string | null) {
    try {
      const blobUrl = await fetchProtectedBlobUrl(url);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = name || 'attachment';
      a.click();
    } catch {
      showToast('error', 'تعذر تحميل المرفق');
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="الواجبات المدرسية"
        subtitle="نشر الواجبات مع المرفقات والصور ومواعيد التسليم (عرض للقراءة للطلاب وأولياء الأمور)"
        action={
          canManage && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
            >
              نشر واجب جديد
            </button>
          )
        }
      />

      {loading ? (
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={4} />
        </div>
      ) : homeworks.length === 0 ? (
        <EmptyState title="لا توجد واجبات مدرسية منشورة حالياً" />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto pe-1">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {homeworks.map((hw) => (
              <div
                key={hw.id}
                className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 space-y-2.5 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500 truncate">
                        {hw.subjectNameAr} · {hw.gradeNameAr} - شعبة {hw.sectionName}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold mt-0.5 truncate">{hw.title}</h3>
                    </div>
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                      التسليم: {hw.dueDate}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line line-clamp-4">
                    {hw.details}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>المدرس: {hw.teacherName}</span>
                  {hw.attachmentUrl && (
                    <button
                      type="button"
                      onClick={() => openAttachment(hw.attachmentUrl!, hw.attachmentName)}
                      className="text-teal-800 dark:text-teal-400 font-semibold hover:underline"
                    >
                      {hw.attachmentName || 'تحميل المرفق'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="نشر واجب مدرسي">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={form.sectionId}
              onChange={(e) => setForm({ ...form, sectionId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.gradeNameAr} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.nameAr}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            required
            placeholder="عنوان الواجب *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <textarea
            rows={4}
            placeholder="تفاصيل الواجب والمطلوب..."
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs">موعد التسليم:</span>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
            </div>
            <label className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer">
              <span>{form.attachmentName || 'إرفاق ملف / صورة'}</span>
              <input type="file" className="hidden" onChange={handleFileUpload} />
            </label>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            نشر الواجب
          </button>
        </form>
      </Modal>
    </div>
  );
}
