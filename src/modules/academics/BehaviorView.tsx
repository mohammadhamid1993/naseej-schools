import React, { useCallback, useEffect, useState } from 'react';
import { hasPermission } from '../../../shared/permissions';
import type { BehaviorRecord, Student } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function BehaviorView() {
  const { user, activeYearId, showToast } = useApp();
  const canManage = user ? hasPermission(user.role, 'behavior.manage') : false;

  const [records, setRecords] = useState<BehaviorRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    studentId: 0,
    recordType: 'warning' as BehaviorRecord['recordType'],
    title: '',
    description: '',
    actionTaken: '',
    incidentDate: new Date().toISOString().slice(0, 10),
    notifyParent: true,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const bRes = await apiFetch<{ records: BehaviorRecord[] }>(`/api/behavior?academicYearId=${activeYearId}`);
      setRecords(bRes.records);
      if (canManage) {
        const sRes = await apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}`);
        setStudents(sRes.students);
        if (sRes.students.length > 0 && !form.studentId) {
          setForm((p) => ({ ...p, studentId: sRes.students[0].id }));
        }
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل سجل السلوك');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canManage, form.studentId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/behavior', {
        method: 'POST',
        body: JSON.stringify({ ...form, academicYearId: activeYearId }),
      });
      setShowAdd(false);
      setForm((p) => ({ ...p, title: '', description: '', actionTaken: '' }));
      await loadAll();
      showToast('success', 'تم تسجيل الملاحظة السلوكية بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل التسجيل');
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="السلوك والانضباط المدرسي"
        subtitle="تسجيل المخالفات، التنبيهات، والملاحظات الإدارية مع الإجراءات المتخذة وإشعار ولي الأمر"
        action={
          canManage && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
            >
              تسجيل مخالفة / تنبيه
            </button>
          )
        }
      />

      {loading ? (
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={4} />
        </div>
      ) : records.length === 0 ? (
        <EmptyState title="لا توجد مخالفات أو تنبيهات مسجلة" />
      ) : (
        <div className="flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">التاريخ</th>
                <th className="text-start py-3 px-4">الطالب</th>
                <th className="text-start py-3 px-4">النوع</th>
                <th className="text-start py-3 px-4">الموضوع والتفاصيل</th>
                <th className="text-start py-3 px-4">الإجراء المتخذ</th>
                <th className="text-start py-3 px-4">المسجل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 tabular-nums">{r.incidentDate}</td>
                  <td className="py-3 px-4 font-semibold">{r.studentName}</td>
                  <td className="py-3 px-4 font-semibold">
                    {r.recordType === 'violation' ? (
                      <span className="text-rose-700 dark:text-rose-400">مخالفة</span>
                    ) : r.recordType === 'warning' ? (
                      <span className="text-amber-700 dark:text-amber-400">تنبيه</span>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-300">ملاحظة إدارية</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold">{r.title}</div>
                    {r.description && <div className="text-slate-500 mt-0.5">{r.description}</div>}
                  </td>
                  <td className="py-3 px-4">{r.actionTaken || '—'}</td>
                  <td className="py-3 px-4 text-slate-500">{r.recordedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="تسجيل حالة سلوكية / إدارية">
        <form onSubmit={handleCreate} className="space-y-4">
          <select
            value={form.studentId}
            onChange={(e) => setForm({ ...form, studentId: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.schoolCode})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={form.recordType}
              onChange={(e) =>
                setForm({ ...form, recordType: e.target.value as BehaviorRecord['recordType'] })
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="warning">تنبيه</option>
              <option value="violation">مخالفة</option>
              <option value="admin_note">ملاحظة إدارية</option>
            </select>
            <input
              type="date"
              value={form.incidentDate}
              onChange={(e) => setForm({ ...form, incidentDate: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <input
            type="text"
            required
            placeholder="عنوان الحالة *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <textarea
            rows={3}
            placeholder="التفاصيل..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <input
            type="text"
            placeholder="الإجراء الإداري المتخذ"
            value={form.actionTaken}
            onChange={(e) => setForm({ ...form, actionTaken: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={form.notifyParent}
              onChange={(e) => setForm({ ...form, notifyParent: e.target.checked })}
            />
            <span>إرسال إشعار داخل التطبيق إلى ولي الأمر</span>
          </label>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ السجل
          </button>
        </form>
      </Modal>
    </div>
  );
}
