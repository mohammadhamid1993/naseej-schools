import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ROLE_LABELS } from '../../../shared/i18n';
import type { Homework, Student, TimetableSlot } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { LoadingSkeleton, SimpleBarChart, StatCard } from '../../components/ui/Primitives';

interface EarlyWarningItem {
  id: string;
  severity: 'high' | 'medium';
  category: 'attendance' | 'grades' | 'finance';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  studentId?: number;
  targetNav: 'attendance' | 'exams' | 'finance' | 'students';
}

interface ExecutiveStats {
  students: {
    total: number;
    byStage: Array<{ stageNameAr: string; count: number }>;
    byGrade: Array<{ gradeNameAr: string; count: number }>;
    passedEntries: number;
    failedEntries: number;
    approvedEntries: number;
    totalGradeEntries: number;
  };
  attendance: {
    date: string;
    present: number;
    absent: number;
    late: number;
    totalMarked: number;
    trend: Array<{ date: string; present: number; absent: number; late: number }>;
  };
  finance: {
    collectedTuition: number;
    outstandingDebts: number;
    totalRevenue: number;
    expenses: number;
    salariesPaid: number;
    cashboxBalance: number;
    overdueStudentsCount: number;
  };
  admin: {
    staff: { teachersCount: number; employeesCount: number; totalStaff: number } | null;
    leavesCount: number;
    announcementsCount: number;
  };
  earlyWarnings: EarlyWarningItem[];
}

function PastelStudyCornerSvg() {
  return (
    <svg viewBox="0 0 120 110" className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 select-none" aria-hidden="true">
      <circle cx="62" cy="56" r="44" fill="#FFFFFF" fillOpacity="0.45" />
      <rect x="34" y="24" width="52" height="58" rx="10" fill="#FFFFFF" fillOpacity="0.88" />
      <rect x="42" y="34" width="36" height="6" rx="3" fill="#6AA88B" />
      <rect x="42" y="45" width="26" height="5" rx="2.5" fill="#D4C7A3" />
      <rect x="42" y="55" width="32" height="5" rx="2.5" fill="#9EC3E6" />
      <circle cx="82" cy="74" r="14" fill="#F29E74" />
      <path d="M77 74l3.5 3.5 6.5-7" stroke="#FFFFFF" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function getWeekDaysAround(dateIso: string, locale: 'ar' | 'en') {
  const base = new Date(`${dateIso}T12:00:00`);
  const dayOfWeek = base.getDay();
  const start = new Date(base);
  start.setDate(base.getDate() - dayOfWeek);

  const dayNamesAr = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const dayNamesEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date(start);
    d.setDate(start.getDate() + idx);
    const iso = d.toISOString().slice(0, 10);
    return {
      iso,
      dayIndex: d.getDay(),
      shortLabel: locale === 'ar' ? dayNamesAr[d.getDay()] : dayNamesEn[d.getDay()],
      dayNum: d.getDate(),
    };
  });
}

export function DashboardView() {
  const {
    user,
    school,
    academicYears,
    activeYearId,
    locale,
    setActiveNav,
    openStudentOverview,
    linkedChildren,
    selectedChildId,
  } = useApp();
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().slice(0, 10));
  const [execData, setExecData] = useState<ExecutiveStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [studentSlots, setStudentSlots] = useState<TimetableSlot[]>([]);
  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [financeSummary, setFinanceSummary] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    if (user.role === 'principal' || user.role === 'vice_admin') {
      apiFetch<ExecutiveStats>(
        `/api/dashboard/executive?academicYearId=${activeYearId}&date=${encodeURIComponent(dateFilter)}`
      )
        .then(setExecData)
        .catch(() => {})
        .finally(() => setLoading(false));
    } else if (user.role === 'accountant') {
      apiFetch<{ summary: Record<string, number> }>(`/api/finance/reports?academicYearId=${activeYearId}`)
        .then((res) => setFinanceSummary(res.summary))
        .catch(() => {})
        .finally(() => setLoading(false));
    } else {
      Promise.all([
        apiFetch<{ slots: TimetableSlot[] }>(`/api/timetables?academicYearId=${activeYearId}`),
        apiFetch<{ homeworks: Homework[] }>(`/api/homeworks?academicYearId=${activeYearId}`),
      ])
        .then(([tt, hw]) => {
          setStudentSlots(tt.slots);
          setHomeworks(hw.homeworks);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [user, activeYearId, dateFilter]);

  const weekDays = useMemo(() => getWeekDaysAround(dateFilter, locale), [dateFilter, locale]);
  const monthLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-IQ' : 'en-US', {
        month: 'short',
        year: 'numeric',
      }).format(new Date(`${dateFilter}T12:00:00`));
    } catch {
      return dateFilter.slice(0, 7);
    }
  }, [dateFilter, locale]);

  if (!user) return null;

  const isAr = locale === 'ar';
  const ChevronEnd = isAr ? ChevronLeft : ChevronRight;
  const activeYearName = academicYears.find((y) => y.id === activeYearId)?.name || '';
  const schoolName = isAr
    ? school?.schoolNameAr || 'مدرسة المتميزين الأهلية'
    : school?.schoolNameEn || 'Al Mumayizeen Private School';

  const headerTitle = isAr
    ? `${ROLE_LABELS[user.role].ar} · ${user.fullName}`
    : `${ROLE_LABELS[user.role].en} · ${user.fullName}`;

  const greetingHeader = (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 min-w-0">
      <div className="min-w-0">
        <h1 className="text-lg sm:text-xl font-bold text-[#1A1C22] dark:text-white tracking-tight truncate">
          {headerTitle}
        </h1>
        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
          {schoolName}
          {activeYearName ? ` · ${isAr ? 'السنة الدراسية' : 'Academic Year'} ${activeYearName}` : ''} · {monthLabel}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">{monthLabel}</span>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => e.target.value && setDateFilter(e.target.value)}
          aria-label={isAr ? 'تغيير التاريخ' : 'Select date'}
          className="h-8 px-3 rounded-full bg-white dark:bg-[#1A1C22] border border-slate-200/80 dark:border-slate-700 text-xs font-semibold tabular-nums text-[#1A1C22] dark:text-slate-100 shadow-xs"
        />
      </div>
    </div>
  );

  const weekStrip = (
    <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[20px] p-1.5 sm:p-2 shadow-xs">
      <div className="grid grid-cols-7 gap-1">
        {weekDays.map((day) => {
          const active = day.iso === dateFilter;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setDateFilter(day.iso)}
              className={`py-1.5 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all ${
                active
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-[#F7F7F5] dark:hover:bg-slate-800/70'
              }`}
            >
              <span className={`text-[10px] font-medium ${active ? 'opacity-80' : 'text-slate-400'}`}>
                {day.shortLabel}
              </span>
              <span className="text-xs font-bold tabular-nums">{day.dayNum}</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  // Principal & Vice Admin View
  if (user.role === 'principal' || user.role === 'vice_admin') {
    const attRate =
      execData && execData.attendance.totalMarked > 0
        ? Math.round((execData.attendance.present / execData.attendance.totalMarked) * 100)
        : 0;

    const moduleCards = execData
      ? [
          {
            nav: 'students' as const,
            title: isAr ? 'الطلاب والشعب الدراسية' : 'Students & Sections',
            metric: `${execData.students.total} ${isAr ? 'طالب' : 'students'}`,
            detail: execData.students.byStage.map((s) => `${s.stageNameAr}: ${s.count}`).join(' · ') || '—',
          },
          {
            nav: 'attendance' as const,
            title: isAr ? 'الحضور والغياب اليومي' : 'Daily Attendance',
            metric: `${attRate}%`,
            detail: isAr
              ? `حاضر: ${execData.attendance.present} · غائب: ${execData.attendance.absent} · متأخر: ${execData.attendance.late}`
              : `Present: ${execData.attendance.present} · Absent: ${execData.attendance.absent} · Late: ${execData.attendance.late}`,
          },
          {
            nav: 'finance' as const,
            title: isAr ? 'الإيرادات والمصروفات' : 'Revenue & Expenses',
            metric: `${execData.finance.totalRevenue.toLocaleString()} د.ع`,
            detail: isAr
              ? `المصروفات والرواتب: ${(execData.finance.expenses + execData.finance.salariesPaid).toLocaleString()} د.ع`
              : `Expenses & Salaries: ${(execData.finance.expenses + execData.finance.salariesPaid).toLocaleString()} IQD`,
          },
          {
            nav: 'exams' as const,
            title: isAr ? 'نتائج الامتحانات' : 'Exam Results',
            metric: `${execData.students.passedEntries + execData.students.failedEntries} ${isAr ? 'قيد' : 'entries'}`,
            detail: isAr
              ? `ناجح: ${execData.students.passedEntries} · راسب: ${execData.students.failedEntries}`
              : `Pass: ${execData.students.passedEntries} · Fail: ${execData.students.failedEntries}`,
          },
          {
            nav: 'staff' as const,
            title: isAr ? 'الكادر الوظيفي والإجازات' : 'Staff & Leaves',
            metric: `${execData.admin.staff?.totalStaff ?? 0} ${isAr ? 'موظف' : 'staff'}`,
            detail: isAr
              ? `مدرسون: ${execData.admin.staff?.teachersCount ?? 0} · إجازات مسجلة: ${execData.admin.leavesCount}`
              : `Teachers: ${execData.admin.staff?.teachersCount ?? 0} · Leaves: ${execData.admin.leavesCount}`,
          },
          {
            nav: 'communications' as const,
            title: isAr ? 'الإعلانات والوثائق الرسمية' : 'Notices & Official PDFs',
            metric: `${execData.admin.announcementsCount} ${isAr ? 'إعلان' : 'notices'}`,
            detail: isAr ? 'نشر التعميمات، متابعة الرسائل، وإصدار الكتب الرسمية' : 'Announcements and official letters',
          },
        ]
      : [];

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-2.5">
          <div className="lg:col-span-5">{greetingHeader}</div>
          <div className="lg:col-span-7">{weekStrip}</div>
        </div>

        {loading || !execData ? (
          <div className="flex-1 min-h-0">
            <LoadingSkeleton rows={5} />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {/* Row 1: Dual Pastel Hero Spotlights + 4 Compact StatCards */}
            <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
              <section className="lg:col-span-5 pastel-sage-sand rounded-[24px] p-4 flex items-center justify-between gap-3 border border-emerald-900/5 dark:border-white/5 shadow-xs">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="text-[11px] font-semibold text-emerald-900/75 dark:text-emerald-200/80">
                    {isAr ? `الدوام اليومي · ${dateFilter}` : `Daily Operations · ${dateFilter}`}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-[#1A1C22] dark:text-white tracking-tight">
                    {isAr ? `نسبة الحضور ${attRate}%` : `${attRate}% Attendance Today`}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#1A1C22]/75 dark:text-slate-300 tabular-nums">
                    {isAr
                      ? `${execData.attendance.present} حاضر من أصل ${execData.attendance.totalMarked || execData.students.total} طالب`
                      : `${execData.attendance.present} present of ${execData.attendance.totalMarked || execData.students.total}`}
                  </p>
                  <div className="max-w-xs h-1.5 w-full bg-white/70 dark:bg-black/30 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#161618] dark:bg-emerald-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, attRate)}%` }}
                    />
                  </div>
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => setActiveNav('attendance')}
                      className="h-8 px-4 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] text-xs font-bold shadow-sm hover:opacity-90"
                    >
                      {isAr ? 'كشف الحضور اليومي' : 'Attendance Sheet'}
                    </button>
                  </div>
                </div>
                <PastelStudyCornerSvg />
              </section>

              <section className="lg:col-span-3 pastel-blush-rose rounded-[24px] p-4 flex flex-col justify-between gap-2.5 border border-rose-900/5 dark:border-white/5 shadow-xs">
                <div>
                  <div className="text-[11px] font-bold text-[#1A1C22]/75 dark:text-rose-200/80 tabular-nums">
                    {isAr ? 'الوضع المالي والصندوق' : 'Financial Cashbox'} · {activeYearName || dateFilter}
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold tabular-nums text-[#1A1C22] dark:text-white truncate">
                    {execData.finance.cashboxBalance.toLocaleString()} د.ع
                  </div>
                  <p className="mt-1 text-[11px] text-[#1A1C22]/75 dark:text-slate-300 tabular-nums truncate">
                    {isAr
                      ? `المحصل: ${execData.finance.collectedTuition.toLocaleString()} · المتبقي: ${execData.finance.outstandingDebts.toLocaleString()}`
                      : `Collected: ${execData.finance.collectedTuition.toLocaleString()} · Due: ${execData.finance.outstandingDebts.toLocaleString()}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveNav('finance')}
                    className="h-8 px-3.5 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] text-xs font-bold"
                  >
                    {isAr ? 'المالية' : 'Finance'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('students')}
                    className="h-8 px-3 rounded-full bg-white/80 dark:bg-black/30 text-[#1A1C22] dark:text-white text-xs font-bold"
                  >
                    {isAr ? `الطلاب (${execData.students.total})` : `Students (${execData.students.total})`}
                  </button>
                </div>
              </section>

              <div className="lg:col-span-4 grid grid-cols-2 gap-2.5">
                <StatCard
                  label={isAr ? 'الطلاب الفعالون' : 'Active Students'}
                  value={execData.students.total}
                  subtext={execData.students.byStage[0]?.stageNameAr || '—'}
                  tone="teal"
                />
                <StatCard
                  label={isAr ? 'الكادر الوظيفي' : 'Active Staff'}
                  value={execData.admin.staff?.totalStaff ?? 0}
                  subtext={
                    isAr
                      ? `${execData.admin.staff?.teachersCount ?? 0} مدرس · ${execData.admin.leavesCount} إجازة`
                      : `${execData.admin.staff?.teachersCount ?? 0} teachers · ${execData.admin.leavesCount} leaves`
                  }
                  tone="neutral"
                />
                <StatCard
                  label={isAr ? 'الدرجات المعتمدة' : 'Approved Grades'}
                  value={`${execData.students.approvedEntries}/${execData.students.totalGradeEntries}`}
                  subtext={
                    isAr
                      ? `ناجح: ${execData.students.passedEntries} · راسب: ${execData.students.failedEntries}`
                      : `Pass: ${execData.students.passedEntries} · Fail: ${execData.students.failedEntries}`
                  }
                  tone="green"
                />
                <StatCard
                  label={isAr ? 'ذمم غير مسددة' : 'Overdue Accounts'}
                  value={`${execData.finance.overdueStudentsCount} ${isAr ? 'طالب' : 'students'}`}
                  subtext={`${execData.finance.outstandingDebts.toLocaleString()} د.ع`}
                  tone={execData.finance.overdueStudentsCount > 0 ? 'amber' : 'neutral'}
                />
              </div>
            </div>

            {/* Row 2: Full-Height Bento — Early Warnings + Quick Modules & Charts */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
              <section className="lg:col-span-6 flex flex-col min-h-0 gap-2.5 overflow-y-auto no-scrollbar">
                {execData.earlyWarnings && execData.earlyWarnings.length > 0 && (
                  <div className="shrink-0 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[20px] p-3.5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs sm:text-sm font-bold text-[#1A1C22] dark:text-white">
                        {isAr ? 'مؤشرات الإنذار المبكر' : 'Early Warning Indicators'}
                      </h2>
                      <span className="text-[11px] font-bold tabular-nums text-amber-700 dark:text-amber-300">
                        {execData.earlyWarnings.length} {isAr ? 'تنبيه' : 'alerts'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {execData.earlyWarnings.slice(0, 4).map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => (w.studentId ? openStudentOverview(w.studentId) : setActiveNav(w.targetNav))}
                          className={`text-start p-2.5 rounded-2xl border transition-colors ${
                            w.severity === 'high'
                              ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/70 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                              : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-900/50 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                          }`}
                        >
                          <div className="text-xs font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                            {isAr ? w.titleAr : w.titleEn}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 truncate tabular-nums">
                            {isAr ? w.detailAr : w.detailEn}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <h2 className="shrink-0 text-xs sm:text-sm font-bold text-[#1A1C22] dark:text-white px-0.5">
                  {isAr ? 'ملخص الأقسام الإدارية والأكاديمية' : 'Departments & Modules Summary'}
                </h2>
                <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 gap-2.5 auto-rows-fr">
                  {moduleCards.map((row) => (
                    <button
                      key={row.nav}
                      type="button"
                      onClick={() => setActiveNav(row.nav)}
                      className="w-full h-full text-start px-3.5 py-2.5 rounded-[18px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                          {row.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {row.detail}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs sm:text-sm font-bold tabular-nums text-[#1A1C22] dark:text-slate-100">
                          {row.metric}
                        </span>
                        <ChevronEnd className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3 min-h-0">
                <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex flex-col min-h-0">
                  <h2 className="shrink-0 text-xs sm:text-sm font-bold text-[#1A1C22] dark:text-slate-100 mb-2.5">
                    توزيع الطلاب حسب الصفوف
                  </h2>
                  <div className="flex-1 min-h-0 overflow-y-auto pe-1">
                    <SimpleBarChart
                      data={execData.students.byGrade.map((g) => ({ label: g.gradeNameAr, value: g.count }))}
                      unit="طالب"
                    />
                  </div>
                </div>

                <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex flex-col min-h-0">
                  <h2 className="shrink-0 text-xs sm:text-sm font-bold text-[#1A1C22] dark:text-slate-100 mb-2.5">
                    اتجاه الحضور والغياب (آخر 14 يوماً)
                  </h2>
                  <div className="flex-1 min-h-0 overflow-y-auto pe-1">
                    <SimpleBarChart
                      data={execData.attendance.trend.map((t) => ({
                        label: t.date,
                        value: t.present,
                        secondaryValue: t.absent + t.late,
                      }))}
                      unit="حاضر / غائب"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Accountant Overview
  if (user.role === 'accountant') {
    const collected = financeSummary?.collectedTuition ?? 0;
    const due = financeSummary?.outstandingDebts ?? 0;
    const collectRatio = collected + due > 0 ? Math.round((collected / (collected + due)) * 100) : 0;

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        <div className="shrink-0">{greetingHeader}</div>

        {loading ? (
          <div className="flex-1 min-h-0">
            <LoadingSkeleton rows={4} />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <section className="shrink-0 pastel-sage-sand rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-emerald-900/5 dark:border-white/5 shadow-xs">
              <div className="space-y-2 flex-1">
                <div className="text-xs font-semibold text-emerald-900/75 dark:text-emerald-200/80">
                  {schoolName} · {activeYearName}
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tabular-nums text-[#1A1C22] dark:text-white">
                  {(financeSummary?.cashboxBalance ?? 0).toLocaleString()} د.ع
                </h2>
                <p className="text-xs text-[#1A1C22]/75 dark:text-slate-300">
                  رصيد الصندوق المالي الحالي · نسبة التحصيل {collectRatio}%
                </p>
                <div className="max-w-sm h-2 bg-white/70 dark:bg-black/30 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#161618] dark:bg-emerald-400"
                    style={{ width: `${Math.min(100, collectRatio)}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('finance')}
                className="h-10 px-5 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] text-xs font-bold shrink-0"
              >
                فتح السجل المالي
              </button>
            </section>

            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                label="الأقساط المحصلة"
                value={`${collected.toLocaleString()} د.ع`}
                tone="green"
              />
              <StatCard
                label="الديون والمتأخرات"
                value={`${due.toLocaleString()} د.ع`}
                tone={due > 0 ? 'amber' : 'neutral'}
              />
              <StatCard
                label="إجمالي الإيرادات"
                value={`${(financeSummary?.totalRevenue ?? 0).toLocaleString()} د.ع`}
                tone="teal"
              />
              <StatCard
                label="صافي الأرباح"
                value={`${(financeSummary?.netProfit ?? 0).toLocaleString()} د.ع`}
                tone={(financeSummary?.netProfit ?? 0) >= 0 ? 'green' : 'red'}
              />
            </div>

            <section className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-hidden shadow-xs">
              <div className="shrink-0 px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800">
                <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100">ملخص البنود المالية</h2>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                <div className="px-5 py-4 flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">إجمالي الإيرادات (أقساط + إيرادات أخرى)</span>
                  <span className="font-bold tabular-nums">
                    {(financeSummary?.totalRevenue ?? 0).toLocaleString()} د.ع
                  </span>
                </div>
                <div className="px-5 py-4 flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">المصروفات التشغيلية</span>
                  <span className="font-bold tabular-nums">
                    {(financeSummary?.expenses ?? 0).toLocaleString()} د.ع
                  </span>
                </div>
                <div className="px-5 py-4 flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">الرواتب المصروفة</span>
                  <span className="font-bold tabular-nums">
                    {(financeSummary?.salariesPaid ?? 0).toLocaleString()} د.ع
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  // Teacher, Student & Parent Overview (inspired directly by Screens 2 & 3)
  const selectedChild: Student | undefined =
    user.role === 'parent'
      ? linkedChildren.find((c) => c.id === selectedChildId) ?? linkedChildren[0]
      : linkedChildren[0];

  const selectedDayOfWeek = new Date(`${dateFilter}T12:00:00`).getDay();
  const daySlots = studentSlots.filter((s) => s.dayOfWeek === selectedDayOfWeek);
  const featuredSlot = daySlots[0] ?? studentSlots[0] ?? null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-2.5">
        <div className="lg:col-span-5">{greetingHeader}</div>
        <div className="lg:col-span-7">{weekStrip}</div>
      </div>

      {loading ? (
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={4} />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {/* Today Class Hero + Quick Stats Row */}
          <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
            <section className="lg:col-span-6 pastel-sage-sand rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-3 border border-emerald-900/5 dark:border-white/5 shadow-xs">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900/75 dark:text-emerald-200">
                  <span>
                    {featuredSlot
                      ? `${featuredSlot.startTime} - ${featuredSlot.endTime}`
                      : dateFilter}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-[#1A1C22] dark:text-white truncate">
                  {featuredSlot
                    ? featuredSlot.subjectNameAr || (isAr ? 'حصة دراسية' : 'Class Session')
                    : isAr
                      ? 'حصة اليوم الدراسي'
                      : "Today's Schedule"}
                </h2>
                <p className="text-xs text-[#1A1C22]/75 dark:text-slate-300 truncate">
                  {featuredSlot
                    ? `${featuredSlot.gradeNameAr} · شعبة ${featuredSlot.sectionName}${
                        featuredSlot.roomName ? ` · ${featuredSlot.roomName}` : ''
                      }`
                    : selectedChild
                      ? `${selectedChild.fullName} · ${selectedChild.gradeNameAr}`
                      : `${daySlots.length} ${isAr ? 'حصص مجدولة' : 'lessons scheduled'}`}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveNav(user.role === 'teacher' ? 'attendance' : 'schedules')}
                    className="h-8 px-4 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] text-xs font-bold shadow-sm hover:opacity-90"
                  >
                    {user.role === 'teacher'
                      ? isAr
                        ? 'تسجيل الحضور'
                        : 'Record Attendance'
                      : isAr
                        ? 'الجدول الأسبوعي'
                        : 'Weekly Schedule'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('homework')}
                    className="h-8 px-3.5 rounded-full bg-white/75 dark:bg-black/25 text-[#1A1C22] dark:text-white text-xs font-bold"
                  >
                    {isAr ? `الواجبات (${homeworks.length})` : `Homework (${homeworks.length})`}
                  </button>
                </div>
              </div>
              <PastelStudyCornerSvg />
            </section>

            <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <StatCard
                label={user.role === 'teacher' ? 'حصص اليوم المختار' : 'حصص اليوم'}
                value={daySlots.length}
                subtext={`إجمالي الأسبوع: ${studentSlots.length}`}
                tone="teal"
              />
              <StatCard
                label="الواجبات المنشورة"
                value={homeworks.length}
                subtext={homeworks[0]?.title || 'لا توجد واجبات حالياً'}
                tone="amber"
              />
              <div className="col-span-2 sm:col-span-1">
                <StatCard
                  label={user.role === 'parent' ? 'الأقساط والنتائج' : 'الدرجات والحضور'}
                  value={user.role === 'teacher' ? 'إدخال الدرجات' : 'سجل التقييم'}
                  subtext={user.role === 'parent' ? 'متابعة الدرجات والأقساط' : 'النتائج وسجل الغياب'}
                  tone="green"
                />
              </div>
            </div>
          </div>

          {/* Day's Lessons Pastel Timeline Cards filling remaining height */}
          <section className="flex-1 min-h-0 flex flex-col bg-white/75 dark:bg-[#1A1C22]/80 border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs">
            <div className="shrink-0 flex items-center justify-between mb-2.5">
              <h2 className="text-sm font-bold text-[#1A1C22] dark:text-white">
                {isAr ? 'جدول حصص اليوم المختار' : "Day's Lessons"}
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveNav('exams')}
                  className="text-xs font-bold text-teal-800 dark:text-teal-400 hover:underline"
                >
                  {user.role === 'teacher' ? 'إدخال الدرجات' : 'الدرجات'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNav(user.role === 'parent' ? 'finance' : 'schedules')}
                  className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:underline"
                >
                  {user.role === 'parent' ? 'كشف الأقساط' : 'الجدول الكامل'}
                </button>
              </div>
            </div>

            {daySlots.length === 0 ? (
              <div className="flex-1 min-h-[140px] flex items-center justify-center rounded-[18px] bg-[#F7F7F5]/80 dark:bg-[#111216]/60 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400 p-4">
                لا توجد حصص مجدولة في هذا اليوم. يمكنك اختيار يوم آخر من شريط الأسبوع أعلاه.
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pe-1">
                {daySlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="p-3.5 rounded-[18px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                        {slot.subjectNameAr}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {slot.gradeNameAr} ({slot.sectionName})
                        {slot.roomName ? ` · ${slot.roomName}` : ''}
                      </div>
                    </div>
                    <div className="px-3 py-1 rounded-full bg-[#F7F7F5] dark:bg-[#111216] text-xs font-bold tabular-nums text-[#1A1C22] dark:text-slate-200 shrink-0">
                      {slot.startTime} - {slot.endTime}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
