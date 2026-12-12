import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { hasPermission } from '../../../shared/permissions';
import type { AttendanceRecord, Section, Student, Subject } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { EmptyState, LoadingSkeleton, SectionHeader, StatCard } from '../../components/ui/Primitives';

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

export function AttendanceView() {
  const { user, activeYearId, selectedChildId, showToast } = useApp();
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
  const [statusMap, setStatusMap] = useState<Record<number, { status: 'present' | 'absent' | 'late'; notes: string }>>({});
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [logs, setLogs] = useState<AttendanceLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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
      const nextMap: Record<number, { status: 'present' | 'absent' | 'late'; notes: string }> = {};
      for (const s of stuRes.students) {
        const existing = attRes.records.find((r) => r.studentId === s.id);
        nextMap[s.id] = {
          status: existing?.status ?? 'present',
          notes: existing?.notes ?? '',
        };
      }
      setStatusMap(nextMap);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل كشف الحضور');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canMark, date, selectedSectionId, showToast]);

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

  async function saveAttendance() {
    if (!selectedSectionId || students.length === 0) return;
    setSaving(true);
    try {
      const entries = students.map((s) => ({
        studentId: s.id,
        status: statusMap[s.id]?.status ?? 'present',
        notes: statusMap[s.id]?.notes ?? '',
      }));
      await apiFetch('/api/attendance/bulk', {
        method: 'POST',
        body: JSON.stringify({
          academicYearId: activeYearId,
          sectionId: selectedSectionId,
          subjectId: selectedSubjectId || null,
          attendanceDate: date,
          entries,
        }),
      });
      showToast('success', 'تم حفظ سجل الحضور وإرسال إشعارات الغياب/التأخير لأولياء الأمور');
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
    <div className="space-y-6">
      <SectionHeader
        title="الحضور والغياب للطلاب"
        subtitle="تسجيل الحضور اليدوي حسب الصف والشعبة، إشعارات فورية لولي الأمر، وسجل كامل للتغييرات"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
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

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : tab === 'mark' && canMark ? (
        students.length === 0 ? (
          <EmptyState title="لا يوجد طلاب في هذه الشعبة" />
        ) : (
          <div className="space-y-4">
            <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
              <table className="w-full text-sm">
                <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-start py-3 px-4">الرقم المدرسي</th>
                    <th className="text-start py-3 px-4">اسم الطالب</th>
                    <th className="text-start py-3 px-4">الحالة</th>
                    <th className="text-start py-3 px-4">ملاحظة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {students.map((st) => {
                    const current = statusMap[st.id]?.status ?? 'present';
                    return (
                      <tr key={st.id}>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">{st.schoolCode}</td>
                        <td className="py-3 px-4 font-semibold">{st.fullName}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setStatusMap((p) => ({ ...p, [st.id]: { ...p[st.id], status: 'present' } }))
                              }
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 border ${
                                current === 'present'
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>حاضر</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setStatusMap((p) => ({ ...p, [st.id]: { ...p[st.id], status: 'absent' } }))
                              }
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 border ${
                                current === 'absent'
                                  ? 'bg-rose-700 text-white border-rose-700'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>غائب</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setStatusMap((p) => ({ ...p, [st.id]: { ...p[st.id], status: 'late' } }))
                              }
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 border ${
                                current === 'late'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>متأخر</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={statusMap[st.id]?.notes ?? ''}
                            onChange={(e) =>
                              setStatusMap((p) => ({
                                ...p,
                                [st.id]: { ...p[st.id], notes: e.target.value },
                              }))
                            }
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
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={saveAttendance}
                className="px-6 py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold disabled:opacity-60"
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
          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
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
        )
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard label="أيام الحضور" value={presentCount} tone="green" icon={<Check className="w-4 h-4" />} />
            <StatCard
              label="أيام الغياب"
              value={absentCount}
              tone={absentCount > 0 ? 'red' : 'neutral'}
              icon={<X className="w-4 h-4" />}
            />
            <StatCard
              label="حالات التأخير"
              value={lateCount}
              tone={lateCount > 0 ? 'amber' : 'neutral'}
              icon={<Clock className="w-4 h-4" />}
            />
          </div>
          {records.length === 0 ? (
            <EmptyState title="لا توجد سجلات حضور في هذا الشهر" />
          ) : (
            <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
              <table className="w-full text-sm">
                <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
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
                      <td className="py-3 px-4 font-semibold">
                        {r.status === 'present' ? 'حاضر' : r.status === 'absent' ? 'غائب' : 'متأخر'}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{r.notes || '—'}</td>
                      <td className="py-3 px-4 text-slate-500">{r.recordedByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
