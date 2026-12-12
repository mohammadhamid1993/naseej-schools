import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Plus, Trash2 } from 'lucide-react';
import type { ParentChildLink, Student } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

interface ParentUserRow {
  id: number;
  fullName: string;
  phone: string;
  isActive: number;
}

export function ParentsView() {
  const { activeYearId, showToast } = useApp();
  const [parents, setParents] = useState<ParentUserRow[]>([]);
  const [links, setLinks] = useState<ParentChildLink[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreateParent, setShowCreateParent] = useState(false);
  const [parentForm, setParentForm] = useState({ fullName: '', phone: '', password: '' });

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkForm, setLinkForm] = useState({ parentUserId: 0, studentId: 0, relationship: 'الأب' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        apiFetch<{ parents: ParentUserRow[]; links: ParentChildLink[] }>('/api/parents'),
        apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}`),
      ]);
      setParents(pRes.parents);
      setLinks(pRes.links);
      setStudents(sRes.students);
      if (pRes.parents.length > 0 && sRes.students.length > 0) {
        setLinkForm((prev) => ({
          ...prev,
          parentUserId: prev.parentUserId || pRes.parents[0].id,
          studentId: prev.studentId || sRes.students[0].id,
        }));
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل أولياء الأمور');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateParent(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({ ...parentForm, role: 'parent' }),
      });
      setShowCreateParent(false);
      setParentForm({ fullName: '', phone: '', password: '' });
      await loadAll();
      showToast('success', 'تم إنشاء حساب ولي الأمر');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر إنشاء الحساب');
    }
  }

  async function handleLinkChild(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/parents/link', {
        method: 'POST',
        body: JSON.stringify(linkForm),
      });
      setShowLinkModal(false);
      await loadAll();
      showToast('success', 'تم ربط الطالب بولي الأمر بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل الربط');
    }
  }

  async function handleUnlink(parentUserId: number, studentId: number) {
    try {
      await apiFetch(`/api/parents/link?parentUserId=${parentUserId}&studentId=${studentId}`, {
        method: 'DELETE',
      });
      await loadAll();
      showToast('success', 'تم فك الربط');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل فك الربط');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="حسابات أولياء الأمور"
        subtitle="حساب واحد لكل ولي أمر يمكن ربطه بجميع أبنائه المسجلين في المدرسة للتنقل بينهم بسهولة"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateParent(true)}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>حساب ولي أمر جديد</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLinkModal(true)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Link2 className="w-4 h-4" />
              <span>ربط طالب بولي أمر</span>
            </button>
          </div>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : parents.length === 0 ? (
        <EmptyState title="لا توجد حسابات أولياء أمور مسجلة" />
      ) : (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">اسم ولي الأمر</th>
                <th className="text-start py-3 px-4">رقم الهاتف</th>
                <th className="text-start py-3 px-4">الأبناء المرتبطون</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {parents.map((p) => {
                const pLinks = links.filter((l) => l.parentId === p.id);
                return (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold">{p.fullName}</td>
                    <td className="py-3 px-4 tabular-nums text-xs">{p.phone}</td>
                    <td className="py-3 px-4">
                      {pLinks.length === 0 ? (
                        <span className="text-xs text-slate-400">لم يتم ربط أبناء بعد</span>
                      ) : (
                        <div className="space-y-1">
                          {pLinks.map((l) => (
                            <div key={l.studentId} className="flex items-center justify-between text-xs gap-2">
                              <span>
                                {l.studentName} · {l.gradeNameAr} ({l.relationship})
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUnlink(p.id, l.studentId)}
                                className="text-rose-600 hover:text-rose-800"
                                title="فك الربط"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={showCreateParent} onClose={() => setShowCreateParent(false)} title="إنشاء حساب ولي أمر">
        <form onSubmit={handleCreateParent} className="space-y-4">
          <input
            type="text"
            required
            placeholder="الاسم الكامل لولي الأمر"
            value={parentForm.fullName}
            onChange={(e) => setParentForm({ ...parentForm, fullName: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <input
            type="tel"
            required
            dir="ltr"
            placeholder="رقم الهاتف (0770...)"
            value={parentForm.phone}
            onChange={(e) => setParentForm({ ...parentForm, phone: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="كلمة المرور الأولية"
            value={parentForm.password}
            onChange={(e) => setParentForm({ ...parentForm, password: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            إنشاء الحساب
          </button>
        </form>
      </Modal>

      <Modal open={showLinkModal} onClose={() => setShowLinkModal(false)} title="ربط طالب بحساب ولي أمر">
        <form onSubmit={handleLinkChild} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">ولي الأمر</label>
            <select
              value={linkForm.parentUserId}
              onChange={(e) => setLinkForm({ ...linkForm, parentUserId: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">الطالب</label>
            <select
              value={linkForm.studentId}
              onChange={(e) => setLinkForm({ ...linkForm, studentId: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.schoolCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">صلة القرابة</label>
            <input
              type="text"
              value={linkForm.relationship}
              onChange={(e) => setLinkForm({ ...linkForm, relationship: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            ربط الابن بحساب ولي الأمر
          </button>
        </form>
      </Modal>
    </div>
  );
}
