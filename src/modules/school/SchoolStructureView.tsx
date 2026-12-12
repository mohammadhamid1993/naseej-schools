import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Plus } from 'lucide-react';
import type { AcademicYear, GradeLevel, Section, Stage, Subject } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function SchoolStructureView() {
  const { academicYears, activeYearId, refreshSession, showToast } = useApp();

  const [stages, setStages] = useState<Stage[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'stages' | 'sections' | 'subjects' | 'years'>('stages');

  // Modals
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [secGradeId, setSecGradeId] = useState(1);
  const [secName, setSecName] = useState('');
  const [secRoom, setSecRoom] = useState('');
  const [secCapacity, setSecCapacity] = useState(35);

  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [subGradeId, setSubGradeId] = useState(1);
  const [subNameAr, setSubNameAr] = useState('');
  const [subNameEn, setSubNameEn] = useState('');
  const [subMaxScore, setSubMaxScore] = useState(100);
  const [subPassScore, setSubPassScore] = useState(50);

  const [showYearModal, setShowYearModal] = useState(false);
  const [newYearName, setNewYearName] = useState('');
  const [newYearStart, setNewYearStart] = useState('2026-09-15');
  const [newYearEnd, setNewYearEnd] = useState('2027-06-30');

  const [promoteYear, setPromoteYear] = useState<AcademicYear | null>(null);

  const loadStructure = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        stages: Stage[];
        grades: GradeLevel[];
        sections: Section[];
        subjects: Subject[];
      }>(`/api/structure?academicYearId=${activeYearId}`);
      setStages(res.stages);
      setGrades(res.grades);
      setSections(res.sections);
      setSubjects(res.subjects);
      if (res.grades.length > 0) {
        setSecGradeId(res.grades[0].id);
        setSubGradeId(res.grades[0].id);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل الهيكل');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, showToast]);

  useEffect(() => {
    loadStructure();
  }, [loadStructure]);

  async function toggleStage(stage: Stage) {
    try {
      await apiFetch(`/api/stages/${stage.id}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ isActive: stage.isActive !== 1 }),
      });
      await loadStructure();
      showToast('success', 'تم تحديث حالة المرحلة');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل التحديث');
    }
  }

  async function toggleGrade(g: GradeLevel) {
    try {
      await apiFetch(`/api/grades/${g.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: g.isActive === 1 ? 0 : 1 }),
      });
      await loadStructure();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل التحديث');
    }
  }

  async function handleCreateSection(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/sections', {
        method: 'POST',
        body: JSON.stringify({
          gradeId: secGradeId,
          academicYearId: activeYearId,
          name: secName,
          roomName: secRoom,
          capacity: secCapacity,
        }),
      });
      setShowSectionModal(false);
      setSecName('');
      setSecRoom('');
      await loadStructure();
      showToast('success', 'تمت إضافة الشعبة بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر إضافة الشعبة');
    }
  }

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/subjects', {
        method: 'POST',
        body: JSON.stringify({
          gradeId: subGradeId,
          nameAr: subNameAr,
          nameEn: subNameEn,
          maxScore: subMaxScore,
          passingScore: subPassScore,
        }),
      });
      setShowSubjectModal(false);
      setSubNameAr('');
      setSubNameEn('');
      await loadStructure();
      showToast('success', 'تمت إضافة المادة الدراسية');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر إضافة المادة');
    }
  }

  async function handleCreateYear(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/academic-years', {
        method: 'POST',
        body: JSON.stringify({ name: newYearName, startDate: newYearStart, endDate: newYearEnd }),
      });
      setShowYearModal(false);
      setNewYearName('');
      await refreshSession();
      showToast('success', 'تم إنشاء السنة الدراسية الجديدة');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر إنشاء السنة');
    }
  }

  async function handleActivateAndPromote() {
    if (!promoteYear) return;
    try {
      const res = await apiFetch<{ promotedCount: number; retainedCount: number; graduatedCount: number }>(
        `/api/academic-years/${promoteYear.id}/activate-and-promote`,
        { method: 'POST' }
      );
      setPromoteYear(null);
      await refreshSession();
      showToast(
        'success',
        `تم تفعيل السنة والأرشفة: ترحيل ${res.promotedCount} · إبقاء ${res.retainedCount} · تخرج ${res.graduatedCount}`
      );
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل الترحيل والأرشفة');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="الهيكل الدراسي والسنوات الدراسية"
        subtitle="إدارة المراحل (الابتدائية والمتوسطة والإعدادية)، الصفوف، الشعب، المواد، والأرشفة السنوية"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSectionModal(true)}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة شعبة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSubjectModal(true)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة مادة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowYearModal(true)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Archive className="w-4 h-4" />
              <span>سنة دراسية جديدة</span>
            </button>
          </div>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full w-fit overflow-x-auto max-w-full shadow-xs">
        {(
          [
            ['stages', 'المراحل والصفوف'],
            ['sections', 'الشعب الدراسية'],
            ['subjects', 'المواد الدراسية'],
            ['years', 'السنوات والأرشفة'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
              tab === key
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : tab === 'stages' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {stages.map((st) => (
              <div
                key={st.id}
                className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 flex items-center justify-between shadow-xs"
              >
                <div>
                  <div className="text-sm font-bold">{st.nameAr}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{st.nameEn}</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleStage(st)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                    st.isActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {st.isActive ? 'مفعلة' : 'معطلة'}
                </button>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">المرحلة</th>
                  <th className="text-start py-3 px-4">الصف الدراسي</th>
                  <th className="text-start py-3 px-4">الاسم بالإنجليزية</th>
                  <th className="text-end py-3 px-4">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {grades.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-xs text-slate-500">{g.stageNameAr}</td>
                    <td className="py-3 px-4 font-medium">{g.nameAr}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{g.nameEn}</td>
                    <td className="py-3 px-4 text-end">
                      <button
                        type="button"
                        onClick={() => toggleGrade(g)}
                        className={`text-xs font-semibold hover:underline ${
                          g.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {g.isActive ? 'مفعل' : 'معطل'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'sections' ? (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">المرحلة</th>
                <th className="text-start py-3 px-4">الصف</th>
                <th className="text-start py-3 px-4">الشعبة</th>
                <th className="text-start py-3 px-4">القاعة</th>
                <th className="text-end py-3 px-4">السعة القصوى</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sections.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4 text-xs text-slate-500">{s.stageNameAr}</td>
                  <td className="py-3 px-4 font-medium">{s.gradeNameAr}</td>
                  <td className="py-3 px-4 font-semibold">{s.name}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{s.roomName || '—'}</td>
                  <td className="py-3 px-4 text-end tabular-nums">{s.capacity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'subjects' ? (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">الصف</th>
                <th className="text-start py-3 px-4">المادة</th>
                <th className="text-end py-3 px-4">الدرجة العظمى</th>
                <th className="text-end py-3 px-4">درجة النجاح</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {subjects.map((sub) => (
                <tr key={sub.id}>
                  <td className="py-3 px-4 text-xs text-slate-500">{sub.gradeNameAr}</td>
                  <td className="py-3 px-4 font-medium">
                    {sub.nameAr} · <span className="text-xs text-slate-400">{sub.nameEn}</span>
                  </td>
                  <td className="py-3 px-4 text-end tabular-nums">{sub.maxScore}</td>
                  <td className="py-3 px-4 text-end tabular-nums">{sub.passingScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">السنة الدراسية</th>
                <th className="text-start py-3 px-4">من تاريخ</th>
                <th className="text-start py-3 px-4">إلى تاريخ</th>
                <th className="text-start py-3 px-4">الحالة</th>
                <th className="text-end py-3 px-4">الإجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {academicYears.map((y) => (
                <tr key={y.id}>
                  <td className="py-3 px-4 font-bold tabular-nums">{y.name}</td>
                  <td className="py-3 px-4 tabular-nums text-xs">{y.startDate}</td>
                  <td className="py-3 px-4 tabular-nums text-xs">{y.endDate}</td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {y.status === 'active'
                      ? 'فعالة حالياً'
                      : y.status === 'archived'
                        ? 'مؤرشفة (سجل محفوظ)'
                        : 'قادمة'}
                  </td>
                  <td className="py-3 px-4 text-end">
                    {y.status !== 'active' && (
                      <button
                        type="button"
                        onClick={() => setPromoteYear(y)}
                        className="px-3 py-1.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-xs font-semibold"
                      >
                        تفعيل وترحيل الطلاب وأرشفة السابقة
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      <Modal open={showSectionModal} onClose={() => setShowSectionModal(false)} title="إضافة شعبة جديدة">
        <form onSubmit={handleCreateSection} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">الصف الدراسي</label>
            <select
              value={secGradeId}
              onChange={(e) => setSecGradeId(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.stageNameAr} — {g.nameAr}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">اسم الشعبة</label>
              <input
                type="text"
                required
                value={secName}
                onChange={(e) => setSecName(e.target.value)}
                placeholder="ب"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">القاعة</label>
              <input
                type="text"
                value={secRoom}
                onChange={(e) => setSecRoom(e.target.value)}
                placeholder="قاعة 102"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">السعة</label>
              <input
                type="number"
                value={secCapacity}
                onChange={(e) => setSecCapacity(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ الشعبة
          </button>
        </form>
      </Modal>

      <Modal open={showSubjectModal} onClose={() => setShowSubjectModal(false)} title="إضافة مادة دراسية">
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">الصف الدراسي</label>
            <select
              value={subGradeId}
              onChange={(e) => setSubGradeId(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameAr}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">اسم المادة (عربي)</label>
              <input
                type="text"
                required
                value={subNameAr}
                onChange={(e) => setSubNameAr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">اسم المادة (إنجليزي)</label>
              <input
                type="text"
                value={subNameEn}
                onChange={(e) => setSubNameEn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الدرجة العظمى</label>
              <input
                type="number"
                value={subMaxScore}
                onChange={(e) => setSubMaxScore(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">درجة النجاح</label>
              <input
                type="number"
                value={subPassScore}
                onChange={(e) => setSubPassScore(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ المادة
          </button>
        </form>
      </Modal>

      <Modal open={showYearModal} onClose={() => setShowYearModal(false)} title="إنشاء سنة دراسية جديدة">
        <form onSubmit={handleCreateYear} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">اسم السنة الدراسية</label>
            <input
              type="text"
              required
              value={newYearName}
              onChange={(e) => setNewYearName(e.target.value)}
              placeholder="2026-2027"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">تاريخ البداية</label>
              <input
                type="date"
                required
                value={newYearStart}
                onChange={(e) => setNewYearStart(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">تاريخ النهاية</label>
              <input
                type="date"
                required
                value={newYearEnd}
                onChange={(e) => setNewYearEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            إنشاء السنة الدراسية
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(promoteYear)}
        onClose={() => setPromoteYear(null)}
        title="تأكيد الترحيل السنوي وأرشفة السنة السابقة"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            سيتم أرشفة السنة الدراسية الحالية بالكامل دون حذف أي بيانات، وتفعيل سنة{' '}
            <strong>{promoteYear?.name}</strong> مع ترحيل الطلاب الناجحين تلقائياً للصف التالي وإبقاء الطلاب
            الراسبين في صفهم مع حفظ سجلهم الدراسي الكامل.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleActivateAndPromote}
              className="flex-1 py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold"
            >
              تأكيد الأرشفة والترحيل الآن
            </button>
            <button
              type="button"
              onClick={() => setPromoteYear(null)}
              className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm"
            >
              إلغاء
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
