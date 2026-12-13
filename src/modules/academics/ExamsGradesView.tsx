import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hasPermission } from '../../../shared/permissions';
import type { ExamType, Section, Student, StudentGrade, Subject } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, apiMutateWithOutbox } from '../../lib/api';
import { Badge, EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

interface TranscriptResponse {
  student: {
    id: number;
    schoolCode: string;
    fullName: string;
    academicYearName: string;
    stageNameAr: string;
    gradeNameAr: string;
    sectionName: string;
  };
  subjects: Array<{
    subjectId: number;
    subjectNameAr: string;
    maxScore: number;
    passingScore: number;
    weightedScore: number;
    passed: boolean;
    exams: Array<{ examNameAr: string; score: number; maxScore: number }>;
  }>;
  summary: {
    totalScore: number;
    maxPossibleTotal: number;
    average: number;
    passedSubjectsCount: number;
    failedSubjectsCount: number;
    overallStatus: 'passed' | 'conditional' | 'failed';
  };
}

export function ExamsGradesView() {
  const {
    user,
    activeYearId,
    linkedChildren,
    selectedChildId,
    setActiveNav,
    openStudentOverview,
    refreshStorageStats,
    showToast,
  } = useApp();
  const canEnter = user ? hasPermission(user.role, 'grades.enter') : false;
  const canApprove = user ? hasPermission(user.role, 'grades.approve') : false;
  const canManageStructure = user ? hasPermission(user.role, 'academics.manage_structure') : false;

  const [tab, setTab] = useState<'entry' | 'transcript' | 'settings'>(canEnter ? 'entry' : 'transcript');
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [students, setStudents] = useState<Student[]>([]);

  const [sectionId, setSectionId] = useState<number>(0);
  const [subjectId, setSubjectId] = useState<number>(0);
  const [examTypeId, setExamTypeId] = useState<number>(0);
  const [scoreMap, setScoreMap] = useState<Record<number, string>>({});
  const [serverScoreMap, setServerScoreMap] = useState<Record<number, string>>({});
  const [hasDraft, setHasDraft] = useState(false);
  const [existingGrades, setExistingGrades] = useState<StudentGrade[]>([]);
  const scoreInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const mobileScoreRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [transcriptStudentId, setTranscriptStudentId] = useState<number>(0);
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showAddExamType, setShowAddExamType] = useState(false);
  const [examForm, setExamForm] = useState({
    nameAr: '',
    nameEn: '',
    category: 'custom' as ExamType['category'],
    weightPercent: 10,
    maxScore: 100,
  });

  const draftKey =
    canEnter && sectionId && subjectId && examTypeId
      ? `naseej:draft:grades:${activeYearId}:${sectionId}:${subjectId}:${examTypeId}`
      : '';

  const persistDraft = useCallback(
    (next: Record<number, string>) => {
      if (!draftKey || typeof localStorage === 'undefined') return;
      try {
        localStorage.setItem(draftKey, JSON.stringify(next));
        setHasDraft(true);
      } catch {
        // Ignore storage error
      }
    },
    [draftKey]
  );

  const clearDraft = useCallback(
    (restoreServer = false) => {
      if (draftKey && typeof localStorage !== 'undefined') {
        localStorage.removeItem(draftKey);
      }
      setHasDraft(false);
      if (restoreServer) {
        setScoreMap(serverScoreMap);
      }
    },
    [draftKey, serverScoreMap]
  );

  const loadBase = useCallback(async () => {
    const [str, et] = await Promise.all([
      apiFetch<{ sections: Section[]; subjects: Subject[] }>(`/api/structure?academicYearId=${activeYearId}`),
      apiFetch<{ examTypes: ExamType[] }>(`/api/exam-types?academicYearId=${activeYearId}`),
    ]);
    setSections(str.sections);
    setSubjects(str.subjects);
    setExamTypes(et.examTypes);
    if (str.sections.length > 0 && !sectionId) setSectionId(str.sections[0].id);
    if (str.subjects.length > 0 && !subjectId) setSubjectId(str.subjects[0].id);
    if (et.examTypes.length > 0 && !examTypeId) setExamTypeId(et.examTypes[0].id);
  }, [activeYearId, examTypeId, sectionId, subjectId]);

  const loadEntryGrid = useCallback(async () => {
    if (!canEnter || !sectionId || !subjectId || !examTypeId) return;
    setLoading(true);
    try {
      const [stuRes, grRes] = await Promise.all([
        apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}&sectionId=${sectionId}`),
        apiFetch<{ grades: StudentGrade[] }>(
          `/api/grades-sheet?academicYearId=${activeYearId}&sectionId=${sectionId}&subjectId=${subjectId}&examTypeId=${examTypeId}`
        ),
      ]);
      setStudents(stuRes.students);
      setExistingGrades(grRes.grades);
      const map: Record<number, string> = {};
      for (const s of stuRes.students) {
        const found = grRes.grades.find((g) => g.studentId === s.id);
        map[s.id] = found ? String(found.score) : '';
      }
      setServerScoreMap(map);

      let restoredDraft: Record<number, string> | null = null;
      if (draftKey && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(draftKey);
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Record<number, string>;
            if (parsed && typeof parsed === 'object') {
              restoredDraft = { ...map, ...parsed };
            }
          } catch {
            // Ignore
          }
        }
      }

      if (restoredDraft) {
        setScoreMap(restoredDraft);
        setHasDraft(true);
      } else {
        setScoreMap(map);
        setHasDraft(false);
      }

      if (stuRes.students.length > 0 && !transcriptStudentId) {
        setTranscriptStudentId(stuRes.students[0].id);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل جدول الدرجات');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canEnter, draftKey, examTypeId, sectionId, showToast, subjectId, transcriptStudentId]);

  const loadTranscript = useCallback(async () => {
    const targetId =
      user?.role === 'parent'
        ? selectedChildId ?? linkedChildren[0]?.id
        : user?.role === 'student'
          ? linkedChildren[0]?.id
          : transcriptStudentId;

    if (!targetId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<TranscriptResponse>(
        `/api/student-transcript/${targetId}?academicYearId=${activeYearId}`
      );
      setTranscript(res);
    } catch {
      setTranscript(null);
    } finally {
      setLoading(false);
    }
  }, [activeYearId, linkedChildren, selectedChildId, transcriptStudentId, user?.role]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (tab === 'entry' && canEnter) loadEntryGrid();
    else if (tab === 'transcript') loadTranscript();
    else setLoading(false);
  }, [tab, canEnter, loadEntryGrid, loadTranscript]);

  function updateScore(studentId: number, val: string) {
    setScoreMap((prev) => {
      const next = { ...prev, [studentId]: val };
      persistDraft(next);
      return next;
    });
  }

  function handleScoreKeyDown(
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>,
    refs: React.MutableRefObject<Array<HTMLInputElement | null>>
  ) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const target = refs.current[idx + 1];
      if (target) {
        target.focus();
        target.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const target = refs.current[idx - 1];
      if (target) {
        target.focus();
        target.select();
      }
    }
  }

  async function handleSaveBulkGrades() {
    const entries = students
      .filter((s) => scoreMap[s.id] !== '' && scoreMap[s.id] !== undefined)
      .map((s) => ({ studentId: s.id, score: Number(scoreMap[s.id]) }));

    if (entries.length === 0) {
      showToast('error', 'يرجى إدخال درجة واحدة على الأقل');
      return;
    }

    setSaving(true);
    try {
      const res = await apiMutateWithOutbox({
        path: '/api/grades-sheet/bulk',
        method: 'POST',
        body: { academicYearId: activeYearId, subjectId, examTypeId, entries },
        idempotencyKey: `grades-${activeYearId}-${sectionId}-${subjectId}-${examTypeId}`,
      });
      clearDraft(false);
      await refreshStorageStats();
      if (res.queued) {
        setServerScoreMap(scoreMap);
        showToast('success', 'تم حفظ الدرجات محلياً في طابور المزامنة وسيُرفع تلقائياً عند عودة الإنترنت');
      } else {
        await loadEntryGrid();
        showToast('success', 'تم حفظ الدرجات بنجاح (بانتظار اعتماد الإدارة للظهور للطلاب)');
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر حفظ الدرجات');
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveSectionGrades() {
    try {
      await apiFetch('/api/grades-sheet/approve', {
        method: 'POST',
        body: JSON.stringify({ academicYearId: activeYearId, sectionId, examTypeId, approve: true }),
      });
      await loadEntryGrid();
      showToast('success', 'تم اعتماد النتائج ونشرها للطلاب وأولياء الأمور');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل الاعتماد');
    }
  }

  async function handleCreateExamType(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/exam-types', {
        method: 'POST',
        body: JSON.stringify({ ...examForm, academicYearId: activeYearId }),
      });
      setShowAddExamType(false);
      setExamForm({ nameAr: '', nameEn: '', category: 'custom', weightPercent: 10, maxScore: 100 });
      await loadBase();
      showToast('success', 'تمت إضافة نوع الامتحان');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل الإضافة');
    }
  }

  const currentSection = sections.find((s) => s.id === sectionId);
  const gradeSubjects = currentSection
    ? subjects.filter((sub) => sub.gradeId === currentSection.gradeId)
    : subjects;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="الامتحانات والدرجات والنتائج"
        subtitle="إدخال سريع بالأسهم ومفتاح Enter مع حفظ مسودة تلقائي ودعم العمل دون اتصال"
        action={
          <div className="flex items-center gap-2">
            {canApprove && tab === 'entry' && (
              <button
                type="button"
                onClick={handleApproveSectionGrades}
                className="px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                اعتماد ونشر النتائج
              </button>
            )}
            {canManageStructure && (
              <button
                type="button"
                onClick={() => setShowAddExamType(true)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                نوع امتحان جديد
              </button>
            )}
          </div>
        }
      />

      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full overflow-x-auto max-w-full shadow-xs">
          {canEnter && (
            <button
              type="button"
              onClick={() => setTab('entry')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                tab === 'entry'
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              جدول إدخال الدرجات
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('transcript')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              tab === 'transcript'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            كشف الدرجات والنتيجة
          </button>
          {canManageStructure && (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                tab === 'settings'
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              إعدادات الأوزان والامتحانات
            </button>
          )}
        </div>

        {tab === 'entry' && canEnter && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sectionId}
              onChange={(e) => {
                const newSecId = Number(e.target.value);
                setSectionId(newSecId);
                const sec = sections.find((x) => x.id === newSecId);
                const firstSub = subjects.find((sb) => sb.gradeId === sec?.gradeId);
                if (firstSub) setSubjectId(firstSub.id);
              }}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.gradeNameAr} — شعبة {s.name}
                </option>
              ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {(gradeSubjects.length > 0 ? gradeSubjects : subjects).map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.nameAr}
                </option>
              ))}
            </select>
            <select
              value={examTypeId}
              onChange={(e) => setExamTypeId(Number(e.target.value))}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {examTypes.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nameAr} ({et.weightPercent}%)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {tab === 'entry' && canEnter && hasDraft && (
        <div className="shrink-0 px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <span className="font-semibold">مسودة درجات محفوظة محلياً لم تُرسل بعد</span>
          <button
            type="button"
            onClick={() => clearDraft(true)}
            className="text-xs font-bold underline hover:opacity-80"
          >
            استرجاع قيم الخادم
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={5} />
        </div>
      ) : tab === 'entry' && canEnter ? (
        students.length === 0 ? (
          <EmptyState title="لا يوجد طلاب في هذه الشعبة" />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {/* Desktop Table */}
            <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-start py-3 px-4">الرقم المدرسي</th>
                    <th className="text-start py-3 px-4">اسم الطالب</th>
                    <th className="text-start py-3 px-4">الدرجة (Enter / الأسهم للتنقل)</th>
                    <th className="text-start py-3 px-4">الاعتماد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {students.map((st, idx) => {
                    const existing = existingGrades.find((g) => g.studentId === st.id);
                    const max = examTypes.find((e) => e.id === examTypeId)?.maxScore ?? 100;
                    return (
                      <tr key={st.id}>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">{st.schoolCode}</td>
                        <td className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => openStudentOverview(st.id)}
                            className="hover:underline text-start"
                          >
                            {st.fullName}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <input
                              ref={(el) => {
                                scoreInputRefs.current[idx] = el;
                              }}
                              type="number"
                              min={0}
                              max={max}
                              step="0.5"
                              value={scoreMap[st.id] ?? ''}
                              onChange={(e) => updateScore(st.id, e.target.value)}
                              onKeyDown={(e) => handleScoreKeyDown(idx, e, scoreInputRefs)}
                              className="w-28 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
                            />
                            <span className="text-xs text-slate-400 tabular-nums">/ {max}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {existing?.isApproved ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">معتمدة ومنشورة</span>
                          ) : existing ? (
                            <span className="text-amber-700 dark:text-amber-400">بانتظار الاعتماد</span>
                          ) : (
                            <span className="text-slate-400">غير مدخلة</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack */}
            <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
              {students.map((st, idx) => {
                const existing = existingGrades.find((g) => g.studentId === st.id);
                const max = examTypes.find((e) => e.id === examTypeId)?.maxScore ?? 100;
                return (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openStudentOverview(st.id)}
                        className="text-sm font-bold text-start truncate hover:underline"
                      >
                        {st.fullName}
                      </button>
                      <Badge tone={existing?.isApproved ? 'green' : existing ? 'amber' : 'neutral'}>
                        {existing?.isApproved ? 'معتمد' : existing ? 'قيد الاعتماد' : 'جديد'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">{st.schoolCode}</span>
                      <div className="flex items-center gap-2">
                        <input
                          ref={(el) => {
                            mobileScoreRefs.current[idx] = el;
                          }}
                          type="number"
                          min={0}
                          max={max}
                          step="0.5"
                          value={scoreMap[st.id] ?? ''}
                          onChange={(e) => updateScore(st.id, e.target.value)}
                          onKeyDown={(e) => handleScoreKeyDown(idx, e, mobileScoreRefs)}
                          placeholder="الدرجة"
                          className="w-24 h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F7F5] dark:bg-slate-950 text-sm font-bold tabular-nums text-center"
                        />
                        <span className="text-xs text-slate-400 tabular-nums">/ {max}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="shrink-0 flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveBulkGrades}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ درجات الجدول'}
              </button>
            </div>
          </div>
        )
      ) : tab === 'settings' && canManageStructure ? (
        <>
          <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">نوع الامتحان</th>
                  <th className="text-start py-3 px-4">التصنيف</th>
                  <th className="text-end py-3 px-4">الوزن النسبي (%)</th>
                  <th className="text-end py-3 px-4">الدرجة العظمى</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {examTypes.map((et) => (
                  <tr key={et.id}>
                    <td className="py-3 px-4 font-semibold">{et.nameAr}</td>
                    <td className="py-3 px-4 text-xs">{et.category}</td>
                    <td className="py-3 px-4 text-end tabular-nums">{et.weightPercent}%</td>
                    <td className="py-3 px-4 text-end tabular-nums">{et.maxScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2">
            {examTypes.map((et) => (
              <div
                key={et.id}
                className="p-3.5 rounded-[18px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold">{et.nameAr}</div>
                  <div className="text-[11px] text-slate-400">{et.category}</div>
                </div>
                <div className="text-end tabular-nums">
                  <div className="font-bold">{et.weightPercent}%</div>
                  <div className="text-[11px] text-slate-400">من {et.maxScore}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {canEnter && students.length > 0 && (
            <div className="shrink-0 flex flex-wrap items-center gap-2.5">
              <select
                value={transcriptStudentId}
                onChange={(e) => setTranscriptStudentId(Number(e.target.value))}
                className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.schoolCode})
                  </option>
                ))}
              </select>
              {hasPermission(user!.role, 'documents.issue_official') && (
                <button
                  type="button"
                  onClick={() => setActiveNav('documents')}
                  className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  إصدار كشف رسمي PDF
                </button>
              )}
            </div>
          )}

          {!transcript ? (
            <EmptyState
              title="لا توجد نتائج معتمدة متاحة للعرض حالياً"
              description="تظهر النتائج للطلاب وأولياء الأمور فور اعتمادها رسمياً من إدارة المدرسة."
            />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-4 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 sm:p-5 shadow-xs">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-bold">{transcript.student.fullName}</h2>
                  <p className="text-xs text-slate-500">
                    {transcript.student.gradeNameAr} — شعبة {transcript.student.sectionName} ·{' '}
                    {transcript.student.academicYearName} · {transcript.student.schoolCode}
                  </p>
                </div>
                <div className="text-end">
                  <div className="text-xs text-slate-500">المعدل العام والنتيجة</div>
                  <div className="text-xl font-bold tabular-nums text-teal-800 dark:text-teal-400">
                    {transcript.summary.average}% ·{' '}
                    {transcript.summary.overallStatus === 'passed'
                      ? 'ناجح'
                      : transcript.summary.overallStatus === 'conditional'
                        ? 'مكمل'
                        : 'راسب'}
                  </div>
                </div>
              </div>

              <div className="hidden md:block flex-1 min-h-[200px] lg:min-h-0 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="text-start py-2.5 px-3">المادة</th>
                      <th className="text-start py-2.5 px-3">تفاصيل الامتحانات</th>
                      <th className="text-end py-2.5 px-3">المعدل الموزون</th>
                      <th className="text-end py-2.5 px-3">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {transcript.subjects.map((sub) => (
                      <tr key={sub.subjectId}>
                        <td className="py-2.5 px-3 font-medium">{sub.subjectNameAr}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-500 tabular-nums">
                          {sub.exams.length === 0
                            ? 'لا توجد درجات معتمدة'
                            : sub.exams.map((ex) => `${ex.examNameAr}: ${ex.score}/${ex.maxScore}`).join(' · ')}
                        </td>
                        <td className="py-2.5 px-3 text-end font-bold tabular-nums">
                          {sub.weightedScore} / {sub.maxScore}
                        </td>
                        <td className="py-2.5 px-3 text-end text-xs font-semibold">
                          {sub.exams.length === 0 ? (
                            '—'
                          ) : sub.passed ? (
                            <span className="text-emerald-700 dark:text-emerald-400">ناجح</span>
                          ) : (
                            <span className="text-rose-700 dark:text-rose-400">راسب</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2">
                {transcript.subjects.map((sub) => (
                  <div
                    key={sub.subjectId}
                    className="p-3 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">{sub.subjectNameAr}</span>
                      {sub.exams.length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <Badge tone={sub.passed ? 'green' : 'red'}>
                          {sub.passed ? 'ناجح' : 'راسب'} · {sub.weightedScore}/{sub.maxScore}
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {sub.exams.length === 0
                        ? 'لا توجد درجات معتمدة'
                        : sub.exams.map((ex) => `${ex.examNameAr}: ${ex.score}/${ex.maxScore}`).join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <Modal open={showAddExamType} onClose={() => setShowAddExamType(false)} title="إضافة نوع امتحان مخصص">
        <form onSubmit={handleCreateExamType} className="space-y-4">
          <input
            type="text"
            required
            placeholder="اسم الامتحان (مثال: اختبار الفصل الأول)"
            value={examForm.nameAr}
            onChange={(e) => setExamForm({ ...examForm, nameAr: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <div className="grid grid-cols-3 gap-3">
            <select
              value={examForm.category}
              onChange={(e) => setExamForm({ ...examForm, category: e.target.value as ExamType['category'] })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="monthly">شهري</option>
              <option value="midyear">نصف السنة</option>
              <option value="final">نهائي</option>
              <option value="custom">مخصص</option>
            </select>
            <input
              type="number"
              placeholder="الوزن %"
              value={examForm.weightPercent}
              onChange={(e) => setExamForm({ ...examForm, weightPercent: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="number"
              placeholder="الدرجة العظمى"
              value={examForm.maxScore}
              onChange={(e) => setExamForm({ ...examForm, maxScore: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ نوع الامتحان
          </button>
        </form>
      </Modal>
    </div>
  );
}
