import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hasPermission } from '../../../shared/permissions';
import type { AttendanceRecord, Section, Student, Subject } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, apiMutateWithOutbox } from '../../lib/api';
import { Badge, EmptyState, LoadingSkeleton, SectionHeader, StatCard } from '../../components/ui/Primitives';

interface AttendanceLogRow {
  id: number;
  studentName: string;
  attendanceDate: string;
  previousStatus: string | null;
  newStatus: string;
  changedByName: string;
  reason: string;
  changedAt: string;
}

type StatusMap = Record<number, { status: 'present' | 'absent' | 'late'; notes: string }>;

export function AttendanceView() {
  const { user, activeYearId, selectedChildId, openStudentOverview, refreshStorageStats, showToast } = useApp();
  const canMark = user ? hasPermission(user.role, 'attendance.mark') : false;
  const canViewReports = user ? hasPermission(user.role, 'attendance.view_reports') : false;

  const [tab, setTab] = useState<'mark' | 'report' | 'logs'>(canMark ? 'mark' : 'report');
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<number>(0);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number>(0);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [students, setStudents] = useState<Student[]>([]);
  const [statusMap, setStatusMap] = useState<StatusMap>({});
  const [serverMap, setServerMap] = useState<StatusMap>({});
  const [hasDraft, setHasDraft] = useState(false);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [logs, setLogs] = useState<AttendanceLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const noteInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const draftKey =
    canMark && selectedSectionId
      ? `naseej:draft:att:${activeYearId}:${selectedSectionId}:${date}`
      : '';

  const persistDraft = useCallback(
    (next: StatusMap) => {
      if (!draftKey || typeof localStorage === 'undefined') return;
      try {
        localStorage.setItem(draftKey, JSON.stringify(next));
        setHasDraft(true);
      } catch {
        // Ignore quota error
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
        setStatusMap(serverMap);
      }
    },
    [draftKey, serverMap]
  );

  const loadStructure = useCallback(async () => {
    const str = await apiFetch<{ sections: Section[]; subjects: Subject[] }>(
      `/api/structure?academicYearId=${activeYearId}`
    );
    setSections(str.sections);
    setSubjects(str.subjects);
    if (str.sections.length > 0 && !selectedSectionId) {
      setSelectedSectionId(str.sections[0].id);
    }
  }, [activeYearId, selectedSectionId]);

  const loadMarkingSheet = useCallback(async () => {
    if (!canMark || !selectedSectionId) return;
    setLoading(true);
    try {
      const [stuRes, attRes] = await Promise.all([
        apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}&sectionId=${selectedSectionId}`),
        apiFetch<{ records: AttendanceRecord[] }>(
          `/api/attendance?academicYearId=${activeYearId}&sectionId=${selectedSectionId}&date=${date}`
        ),
      ]);
      setStudents(stuRes.students);
      const baseMap: StatusMap = {};
      for (const s of stuRes.students) {
        const existing = attRes.records.find((r) => r.studentId === s.id);
        baseMap[s.id] = {
          status: existing?.status ?? 'present',
          notes: existing?.notes ?? '',
        };
      }
      setServerMap(baseMap);

      let restoredDraft: StatusMap | null = null;
      if (draftKey && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(draftKey);
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as StatusMap;
            if (parsed && typeof parsed === 'object') {
              restoredDraft = { ...baseMap };
              for (const s of stuRes.students) {
                if (parsed[s.id]) {
                  restoredDraft[s.id] = parsed[s.id];
                }
              }
            }
          } catch {
            // Ignore malformed draft
          }
        }
      }

      if (restoredDraft) {
        setStatusMap(restoredDraft);
        setHasDraft(true);
      } else {
        setStatusMap(baseMap);
        setHasDraft(false);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل كشف الحضور');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canMark, date, draftKey, selectedSectionId, showToast]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      let query = `/api/attendance?academicYearId=${activeYearId}&month=${month}`;
      if (canViewReports && selectedSectionId) {
        query += `&sectionId=${selectedSectionId}`;
      } else if (user?.role === 'parent' && selectedChildId) {
        query += `&studentId=${selectedChildId}`;
      }
      const res = await apiFetch<{ records: AttendanceRecord[] }>(query);
      setRecords(res.records);
      if (canViewReports && tab === 'logs') {
        const logRes = await apiFetch<{ logs: AttendanceLogRow[] }>('/api/attendance/logs');
        setLogs(logRes.logs);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل التقارير');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canViewReports, month, selectedChildId, selectedSectionId, showToast, tab, user?.role]);

  useEffect(() => {
    loadStructure();
  }, [loadStructure]);

  useEffect(() => {
    if (tab === 'mark' && canMark) loadMarkingSheet();
    else loadReport();
  }, [tab, canMark, loadMarkingSheet, loadReport]);

  function updateStudentStatus(studentId: number, patch: Partial<{ status: 'present' | 'absent' | 'late'; notes: string }>) {
    setStatusMap((prev) => {
      const next: StatusMap = {
        ...prev,
        [studentId]: {
          status: prev[studentId]?.status ?? 'present',
          notes: prev[studentId]?.notes ?? '',
          ...patch,
        },
      };
      persistDraft(next);
      return next;
    });
  }

  function handleNoteKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = noteInputRefs.current[idx + 1];
      if (next) {
        next.focus();
        next.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = noteInputRefs.current[idx - 1];
      if (prev) {
        prev.focus();
        prev.select();
      }
    }
  }

  async function saveAttendance() {
    if (!selectedSectionId || students.length === 0) return;
    setSaving(true);
    try {
      const entries = students.map((s) => ({
        studentId: s.id,
        status: statusMap[s.id]?.status ?? 'present',
        notes: statusMap[s.id]?.notes ?? '',
      }));
      const res = await apiMutateWithOutbox({
        path: '/api/attendance/bulk',
        method: 'POST',
        body: {
          academicYearId: activeYearId,
          sectionId: selectedSectionId,
          subjectId: selectedSubjectId || null,
          attendanceDate: date,
          entries,
        },
        idempotencyKey: `att-${activeYearId}-${selectedSectionId}-${date}-${selectedSubjectId}`,
      });
      clearDraft(false);
      setServerMap(statusMap);
      await refreshStorageStats();
      if (res.queued) {
        showToast('success', 'تم حفظ الحضور محلياً في طابور المزامنة وسيُرفع تلقائياً عند عودة الإنترنت');
      } else {
        showToast('success', 'تم حفظ سجل الحضور وإرسال إشعارات الغياب/التأخير لأولياء الأمور');
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل حفظ الحضور');
    } finally {
      setSaving(false);
    }
  }

  const presentCount = records.filter((r) => r.status === 'present').length;
  const absentCount = records.filter((r) => r.status === 'absent').length;
  const lateCount = records.filter((r) => r.status === 'late').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="الحضور والغياب للطلاب"
        subtitle="تسجيل الحضور اليدوي حسب الصف والشعبة، إشعارات فورية لولي الأمر، والعمل دون اتصال"
      />

      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full shadow-xs">
          {canMark && (
            <button
              type="button"
              onClick={() => setTab('mark')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                tab === 'mark'
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              تسجيل الحضور اليومي
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'report'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            التقارير والسجل
          </button>
          {canViewReports && (
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                tab === 'logs'
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              سجل التعديلات
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(canMark || canViewReports) && (
            <select
              value={selectedSectionId}
              onChange={(e) => setSelectedSectionId(Number(e.target.value))}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.gradeNameAr} — شعبة {s.name}
                </option>
              ))}
            </select>
          )}
          {tab === 'mark' ? (
            <>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(Number(e.target.value))}
                className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value={0}>حضور عام لليوم</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.nameAr}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
              />
            </>
          ) : (
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
            />
          )}
        </div>
      </div>

      {tab === 'mark' && canMark && hasDraft && (
        <div className="shrink-0 px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <span className="font-semibold">مسودة محلية محفوظة تلقائياً لهذا الكشف</span>
          <button
            type="button"
            onClick={() => clearDraft(true)}
            className="text-xs font-bold underline hover:opacity-80"
          >
            استرجاع آخر حفظ من الخادم
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={5} />
        </div>
      ) : tab === 'mark' && canMark ? (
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
                    <th className="text-start py-3 px-4">الحالة</th>
                    <th className="text-start py-3 px-4">ملاحظة (Enter/أسهم للتنقل)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {students.map((st, idx) => {
                    const current = statusMap[st.id]?.status ?? 'present';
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
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateStudentStatus(st.id, { status: 'present' })}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${
                                current === 'present'
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              حاضر
                            </button>
                            <button
                              type="button"
                              onClick={() => updateStudentStatus(st.id, { status: 'absent' })}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${
                                current === 'absent'
                                  ? 'bg-rose-700 text-white border-rose-700'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              غائب
                            </button>
                            <button
                              type="button"
                              onClick={() => updateStudentStatus(st.id, { status: 'late' })}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${
                                current === 'late'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              متأخر
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            ref={(el) => {
                              noteInputRefs.current[idx] = el;
                            }}
                            type="text"
                            value={statusMap[st.id]?.notes ?? ''}
                            onChange={(e) => updateStudentStatus(st.id, { notes: e.target.value })}
                            onKeyDown={(e) => handleNoteKeyDown(idx, e)}
                            placeholder="سبب أو ملاحظة..."
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack */}
            <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
              {students.map((st) => {
                const current = statusMap[st.id]?.status ?? 'present';
                return (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 space-y-2.5 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openStudentOverview(st.id)}
                        className="text-sm font-bold text-start truncate hover:underline"
                      >
                        {st.fullName}
                      </button>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">{st.schoolCode}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateStudentStatus(st.id, { status: 'present' })}
                        className={`min-h-[44px] rounded-xl text-xs font-bold border ${
                          current === 'present'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        حاضر
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStudentStatus(st.id, { status: 'absent' })}
                        className={`min-h-[44px] rounded-xl text-xs font-bold border ${
                          current === 'absent'
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        غائب
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStudentStatus(st.id, { status: 'late' })}
                        className={`min-h-[44px] rounded-xl text-xs font-bold border ${
                          current === 'late'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        متأخر
                      </button>
                    </div>
                    <input
                      type="text"
                      value={statusMap[st.id]?.notes ?? ''}
                      onChange={(e) => updateStudentStatus(st.id, { notes: e.target.value })}
                      placeholder="ملاحظة اختيارية..."
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F7F5] dark:bg-slate-950 text-xs"
                    />
                  </div>
                );
              })}
            </div>

            <div className="shrink-0 flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={saveAttendance}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ سجل الحضور'}
              </button>
            </div>
          </div>
        )
      ) : tab === 'logs' && canViewReports ? (
        logs.length === 0 ? (
          <EmptyState title="لا توجد تعديلات مسجلة في الحضور" />
        ) : (
          <>
            <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-start py-3 px-4">الطالب</th>
                    <th className="text-start py-3 px-4">التاريخ</th>
                    <th className="text-start py-3 px-4">الحالة السابقة</th>
                    <th className="text-start py-3 px-4">الحالة الجديدة</th>
                    <th className="text-start py-3 px-4">بواسطة</th>
                    <th className="text-start py-3 px-4">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 font-semibold">{l.studentName}</td>
                      <td className="py-3 px-4 tabular-nums">{l.attendanceDate}</td>
                      <td className="py-3 px-4">{l.previousStatus ?? 'جديد'}</td>
                      <td className="py-3 px-4 font-semibold">{l.newStatus}</td>
                      <td className="py-3 px-4">{l.changedByName}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-500">{l.changedAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="p-3.5 rounded-[18px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{l.studentName}</span>
                    <span className="tabular-nums text-slate-400">{l.attendanceDate}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {l.previousStatus ?? 'جديد'} → <span className="font-bold">{l.newStatus}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>{l.changedByName}</span>
                    <span className="tabular-nums">{l.changedAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="shrink-0 grid grid-cols-3 gap-2.5">
            <StatCard label="أيام الحضور" value={presentCount} tone="green" />
            <StatCard
              label="أيام الغياب"
              value={absentCount}
              tone={absentCount > 0 ? 'red' : 'neutral'}
            />
            <StatCard
              label="حالات التأخير"
              value={lateCount}
              tone={lateCount > 0 ? 'amber' : 'neutral'}
            />
          </div>
          {records.length === 0 ? (
            <EmptyState title="لا توجد سجلات حضور في هذا الشهر" />
          ) : (
            <>
              <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="text-start py-3 px-4">التاريخ</th>
                      <th className="text-start py-3 px-4">الطالب</th>
                      <th className="text-start py-3 px-4">الحالة</th>
                      <th className="text-start py-3 px-4">الملاحظات</th>
                      <th className="text-start py-3 px-4">سجل بواسطة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-4 tabular-nums">{r.attendanceDate}</td>
                        <td className="py-3 px-4 font-semibold">{r.studentName}</td>
                        <td className="py-3 px-4">
                          <Badge tone={r.status === 'present' ? 'green' : r.status === 'late' ? 'amber' : 'red'}>
                            {r.status === 'present' ? 'حاضر' : r.status === 'absent' ? 'غائب' : 'متأخر'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{r.notes || '—'}</td>
                        <td className="py-3 px-4 text-slate-500">{r.recordedByName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2">
                {records.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-[18px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{r.studentName}</span>
                      <Badge tone={r.status === 'present' ? 'green' : r.status === 'late' ? 'amber' : 'red'}>
                        {r.status === 'present' ? 'حاضر' : r.status === 'absent' ? 'غائب' : 'متأخر'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="tabular-nums">{r.attendanceDate}</span>
                      <span>{r.recordedByName}</span>
                    </div>
                    {r.notes && <div className="text-slate-600 dark:text-slate-400">{r.notes}</div>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
