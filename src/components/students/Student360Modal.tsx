import React, { useEffect, useState } from 'react';
import { Award, CalendarCheck, FileText, ShieldAlert, User, Wallet, X } from 'lucide-react';
import { ATTENDANCE_STATUS_LABELS } from '../../../shared/i18n';
import { hasPermission } from '../../../shared/permissions';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { Badge, LoadingSkeleton } from '../ui/Primitives';

interface StudentOverviewResponse {
  student: {
    id: number;
    schoolCode: string;
    fullName: string;
    gender: 'male' | 'female';
    birthDate: string;
    phone: string;
    address: string;
    photoUrl: string | null;
    bloodGroup: string;
    healthStatus: string;
    allergies: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    status: string;
    stageNameAr: string | null;
    gradeNameAr: string | null;
    sectionName: string | null;
  };
  academicHistory: Array<{
    id: number;
    academicYearName: string;
    stageNameAr: string;
    gradeNameAr: string;
    sectionName: string;
    enrollmentStatus: string;
    finalAverage: number | null;
  }>;
  parents: Array<{
    parentId: number;
    parentName: string;
    parentPhone: string;
    relationship: string;
  }>;
  attendance: {
    summary: {
      present: number;
      absent: number;
      late: number;
      total: number;
    };
    recent: Array<{
      id: number;
      attendanceDate: string;
      status: 'present' | 'absent' | 'late';
      notes: string;
    }>;
  };
  behaviorRecords: Array<{
    id: number;
    recordType: 'positive' | 'warning' | 'disciplinary';
    title: string;
    description: string;
    actionTaken: string;
    incidentDate: string;
    recordedByName: string;
  }>;
  finance: {
    canView: boolean;
    tuitionPlan: {
      totalAmount: number;
      discountAmount: number;
      discountReason: string;
      netAmount: number;
      paidAmount: number;
      remainingAmount: number;
    } | null;
    payments: Array<{
      id: number;
      amount: number;
      receiptNumber: string;
      entryDate: string;
      description: string;
      status: string;
    }>;
  };
}

interface TranscriptResponse {
  subjects: Array<{
    subjectId: number;
    subjectNameAr: string;
    subjectNameEn: string;
    maxScore: number;
    passingScore: number;
    weightedScore: number;
    percentage: number;
    passed: boolean;
    exams: Array<{
      examNameAr: string;
      score: number;
      maxScore: number;
      isApproved: number;
    }>;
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

type ModalTab = 'info' | 'grades' | 'attendance' | 'behavior_finance';

export function Student360Modal() {
  const { user, locale, activeYearId, studentOverviewId, openStudentOverview, setActiveNav } = useApp();
  const [tab, setTab] = useState<ModalTab>('info');
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState<StudentOverviewResponse | null>(null);
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAr = locale === 'ar';

  useEffect(() => {
    if (!studentOverviewId) {
      setOverview(null);
      setTranscript(null);
      setErrorMsg(null);
      return;
    }

    setTab('info');
    setLoading(true);
    setErrorMsg(null);

    Promise.all([
      apiFetch<StudentOverviewResponse>(
        `/api/students/${studentOverviewId}/overview?academicYearId=${activeYearId}`
      ),
      apiFetch<TranscriptResponse>(
        `/api/student-transcript/${studentOverviewId}?academicYearId=${activeYearId}`
      ).catch(() => null),
    ])
      .then(([ov, tr]) => {
        setOverview(ov);
        setTranscript(tr);
      })
      .catch((err) => {
        setErrorMsg((err as Error)?.message || (isAr ? 'تعذر تحميل ملف الطالب' : 'Failed to load student profile'));
      })
      .finally(() => setLoading(false));
  }, [studentOverviewId, activeYearId, isAr]);

  if (!studentOverviewId) return null;

  const canIssueDocs = user ? hasPermission(user.role, 'documents.issue_official') : false;

  const tabs: Array<{ id: ModalTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'info', label: isAr ? 'البيانات والأسرة' : 'Profile & Family', icon: User },
    { id: 'grades', label: isAr ? 'الدرجات والشهادة' : 'Grades', icon: Award },
    { id: 'attendance', label: isAr ? 'سجل الحضور' : 'Attendance', icon: CalendarCheck },
    {
      id: 'behavior_finance',
      label: overview?.finance.canView
        ? isAr
          ? 'السلوك والمالية'
          : 'Behavior & Finance'
        : isAr
          ? 'السلوك والانضباط'
          : 'Behavior',
      icon: overview?.finance.canView ? Wallet : ShieldAlert,
    },
  ];

  const st = overview?.student;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-xs"
      onClick={() => openStudentOverview(null)}
    >
      <div
        className="w-full sm:max-w-3xl h-[90vh] sm:h-[85vh] bg-white dark:bg-[#1A1C22] rounded-t-[28px] sm:rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Profile Banner */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-[#F7F7F5]/70 dark:bg-[#111216]/70">
          {st ? (
            <div className="flex items-center gap-3 min-w-0">
              {st.photoUrl ? (
                <img
                  src={st.photoUrl}
                  alt={st.fullName}
                  className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-[#161618] dark:bg-white text-white dark:text-[#161618] font-bold text-base flex items-center justify-center shrink-0">
                  {st.fullName.trim().charAt(0)}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-white truncate">
                    {st.fullName}
                  </h2>
                  <Badge tone={st.status === 'active' ? 'green' : 'amber'}>
                    {st.status === 'active' ? (isAr ? 'مستمر' : 'Active') : st.status}
                  </Badge>
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {st.schoolCode}
                  {st.gradeNameAr ? ` · ${st.stageNameAr || ''} - ${st.gradeNameAr} (${st.sectionName || ''})` : ''}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm font-bold text-[#1A1C22] dark:text-white">
              {isAr ? 'الملف الشامل للطالب 360°' : 'Student 360° Profile'}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {canIssueDocs && st && (
              <button
                type="button"
                onClick={() => {
                  openStudentOverview(null);
                  setActiveNav('documents');
                }}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{isAr ? 'الكتب والشهادات' : 'Official PDFs'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openStudentOverview(null)}
              className="w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all ${
                  active
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                    : 'bg-[#F7F7F5] dark:bg-[#111216] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : errorMsg ? (
            <div className="p-6 text-center text-sm text-rose-600 dark:text-rose-400">{errorMsg}</div>
          ) : !overview || !st ? null : (
            <>
              {tab === 'info' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-4 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 space-y-2">
                      <div className="font-bold text-[#1A1C22] dark:text-white">
                        {isAr ? 'المعلومات الشخصية' : 'Personal Info'}
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'الهاتف' : 'Phone'}</span>
                        <span className="font-semibold tabular-nums">{st.phone || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'تاريخ الميلاد' : 'Birth Date'}</span>
                        <span className="font-semibold tabular-nums">{st.birthDate || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'الجنس' : 'Gender'}</span>
                        <span className="font-semibold">{st.gender === 'female' ? (isAr ? 'أنثى' : 'Female') : isAr ? 'ذكر' : 'Male'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'العنوان' : 'Address'}</span>
                        <span className="font-semibold text-end">{st.address || '—'}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 space-y-2">
                      <div className="font-bold text-[#1A1C22] dark:text-white">
                        {isAr ? 'الصحة والطوارئ' : 'Health & Emergency'}
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'فصيلة الدم' : 'Blood Group'}</span>
                        <span className="font-semibold">{st.bloodGroup || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'الحالة الصحية' : 'Health'}</span>
                        <span className="font-semibold">{st.healthStatus || 'سليم'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'الحساسية' : 'Allergies'}</span>
                        <span className="font-semibold">{st.allergies || 'لا يوجد'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{isAr ? 'هاتف الطوارئ' : 'Emergency'}</span>
                        <span className="font-semibold tabular-nums">
                          {st.emergencyContactName ? `${st.emergencyContactName} (${st.emergencyContactPhone})` : st.emergencyContactPhone || '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-bold text-[#1A1C22] dark:text-white">
                      {isAr ? 'أولياء الأمور المرتبطون' : 'Linked Parents'}
                    </div>
                    {overview.parents.length === 0 ? (
                      <div className="text-xs text-slate-400">{isAr ? 'لا يوجد ولي أمر مرتبط حالياً' : 'No linked parent'}</div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {overview.parents.map((p) => (
                          <div
                            key={p.parentId}
                            className="px-3 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-[#111216] flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="font-bold">{p.parentName}</div>
                              <div className="text-[11px] text-slate-500">{p.relationship}</div>
                            </div>
                            <span className="font-semibold tabular-nums">{p.parentPhone}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-bold text-[#1A1C22] dark:text-white">
                      {isAr ? 'التسلسل الدراسي عبر السنوات' : 'Academic History'}
                    </div>
                    {overview.academicHistory.length === 0 ? (
                      <div className="text-xs text-slate-400">{isAr ? 'لا يوجد سجل تاريخي' : 'No history'}</div>
                    ) : (
                      <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                        {overview.academicHistory.map((h) => (
                          <div key={h.id} className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <span className="font-bold tabular-nums">{h.academicYearName}</span> · {h.gradeNameAr} ({h.sectionName})
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {h.finalAverage !== null && (
                                <span className="font-bold tabular-nums">{h.finalAverage}%</span>
                              )}
                              <Badge tone="teal">{h.enrollmentStatus}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'grades' && (
                <div className="space-y-4">
                  {!transcript ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      {isAr ? 'لا يتوفر كشف درجات مسجل لهذه السنة الدراسية.' : 'No transcript available for this academic year.'}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-2.5 text-center">
                        <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800">
                          <div className="text-[11px] text-slate-500">{isAr ? 'المعدل العام' : 'Average'}</div>
                          <div className="mt-1 text-lg font-bold tabular-nums">{transcript.summary.average}%</div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800">
                          <div className="text-[11px] text-slate-500">{isAr ? 'المجموع' : 'Total'}</div>
                          <div className="mt-1 text-lg font-bold tabular-nums">
                            {transcript.summary.totalScore}/{transcript.summary.maxPossibleTotal}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 flex flex-col items-center justify-center">
                          <div className="text-[11px] text-slate-500 mb-1">{isAr ? 'النتيجة' : 'Result'}</div>
                          <Badge
                            tone={
                              transcript.summary.overallStatus === 'passed'
                                ? 'green'
                                : transcript.summary.overallStatus === 'conditional'
                                  ? 'amber'
                                  : 'red'
                            }
                          >
                            {transcript.summary.overallStatus === 'passed'
                              ? isAr
                                ? 'ناجح'
                                : 'Passed'
                              : transcript.summary.overallStatus === 'conditional'
                                ? isAr
                                  ? 'مكمل'
                                  : 'Conditional'
                                : isAr
                                  ? 'راسب'
                                  : 'Failed'}
                          </Badge>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-200/70 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-2xl overflow-hidden">
                        {transcript.subjects.map((sub) => (
                          <div key={sub.subjectId} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-bold text-[#1A1C22] dark:text-white truncate">
                                {isAr ? sub.subjectNameAr : sub.subjectNameEn}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                {sub.exams.length > 0
                                  ? sub.exams.map((e) => `${e.examNameAr}: ${e.score}/${e.maxScore}`).join(' · ')
                                  : isAr
                                    ? 'لم تُرصد درجات بعد'
                                    : 'No exam scores'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-bold tabular-nums">
                                {sub.weightedScore}/{sub.maxScore}
                              </span>
                              <Badge tone={sub.passed ? 'green' : 'red'}>
                                {sub.passed ? (isAr ? 'ناجح' : 'Pass') : isAr ? 'راسب' : 'Fail'}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {tab === 'attendance' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="p-3 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800">
                      <div className="text-[11px] text-slate-500">{isAr ? 'الإجمالي' : 'Total'}</div>
                      <div className="mt-1 text-base font-bold tabular-nums">{overview.attendance.summary.total}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300">{isAr ? 'حاضر' : 'Present'}</div>
                      <div className="mt-1 text-base font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
                        {overview.attendance.summary.present}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50">
                      <div className="text-[11px] text-rose-800 dark:text-rose-300">{isAr ? 'غائب' : 'Absent'}</div>
                      <div className="mt-1 text-base font-bold tabular-nums text-rose-900 dark:text-rose-200">
                        {overview.attendance.summary.absent}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50">
                      <div className="text-[11px] text-amber-800 dark:text-amber-300">{isAr ? 'متأخر' : 'Late'}</div>
                      <div className="mt-1 text-base font-bold tabular-nums text-amber-900 dark:text-amber-200">
                        {overview.attendance.summary.late}
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-200/70 dark:border-slate-800 rounded-2xl divide-y divide-slate-200/70 dark:divide-slate-800">
                    {overview.attendance.recent.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        {isAr ? 'لا توجد قيود حضور مسجلة' : 'No attendance records'}
                      </div>
                    ) : (
                      overview.attendance.recent.map((r) => (
                        <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <span className="font-bold tabular-nums">{r.attendanceDate}</span>
                            {r.notes && <span className="ms-2 text-slate-500">· {r.notes}</span>}
                          </div>
                          <Badge tone={r.status === 'present' ? 'green' : r.status === 'late' ? 'amber' : 'red'}>
                            {ATTENDANCE_STATUS_LABELS[r.status]?.[locale] || r.status}
                          </Badge>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'behavior_finance' && (
                <div className="space-y-4">
                  <div className="border border-slate-200/70 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#1A1C22] dark:text-white">
                      {isAr ? 'سجل السلوك والانضباط' : 'Behavior & Discipline'}
                    </div>
                    {overview.behaviorRecords.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        {isAr ? 'لا توجد ملاحظات سلوكية مسجلة.' : 'No behavior records.'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {overview.behaviorRecords.map((b) => (
                          <div
                            key={b.id}
                            className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#111216] text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">{b.title}</span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[11px] text-slate-400 tabular-nums">{b.incidentDate}</span>
                                <Badge
                                  tone={b.recordType === 'positive' ? 'green' : b.recordType === 'warning' ? 'amber' : 'red'}
                                >
                                  {b.recordType === 'positive'
                                    ? isAr
                                      ? 'إيجابي'
                                      : 'Positive'
                                    : b.recordType === 'warning'
                                      ? isAr
                                        ? 'تنبيه'
                                        : 'Warning'
                                      : isAr
                                        ? 'انضباطي'
                                        : 'Disciplinary'}
                                </Badge>
                              </div>
                            </div>
                            {b.description && <p className="text-slate-600 dark:text-slate-400">{b.description}</p>}
                            {b.actionTaken && (
                              <p className="text-[11px] text-slate-500">
                                {isAr ? 'الإجراء:' : 'Action:'} {b.actionTaken}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {overview.finance.canView && (
                    <div className="border border-slate-200/70 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="text-xs font-bold text-[#1A1C22] dark:text-white">
                        {isAr ? 'الملف المالي والأقساط' : 'Tuition & Payments'}
                      </div>
                      {overview.finance.tuitionPlan ? (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#111216]">
                            <div className="text-[11px] text-slate-500">{isAr ? 'الصافي' : 'Net'}</div>
                            <div className="mt-1 font-bold tabular-nums">
                              {overview.finance.tuitionPlan.netAmount.toLocaleString()} د.ع
                            </div>
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                              {isAr ? 'المدفوع' : 'Paid'}
                            </div>
                            <div className="mt-1 font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                              {overview.finance.tuitionPlan.paidAmount.toLocaleString()} د.ع
                            </div>
                          </div>
                          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
                            <div className="text-[11px] text-amber-700 dark:text-amber-300">
                              {isAr ? 'المتبقي' : 'Remaining'}
                            </div>
                            <div className="mt-1 font-bold tabular-nums text-amber-800 dark:text-amber-200">
                              {overview.finance.tuitionPlan.remainingAmount.toLocaleString()} د.ع
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">
                          {isAr ? 'لا توجد خطة أقساط مسجلة لهذه السنة.' : 'No tuition plan set.'}
                        </div>
                      )}

                      {overview.finance.payments.length > 0 && (
                        <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs pt-1">
                          {overview.finance.payments.map((p) => (
                            <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <span className="font-bold tabular-nums">{p.receiptNumber || `#${p.id}`}</span> ·{' '}
                                <span className="text-slate-500 tabular-nums">{p.entryDate}</span>
                              </div>
                              <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                                {p.amount.toLocaleString()} د.ع
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
