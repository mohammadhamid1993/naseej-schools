import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  MessageSquare,
  Play,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { ROLE_LABELS } from '../../../shared/i18n';
import type { Homework, Student, TimetableSlot } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { LoadingSkeleton, SimpleBarChart, StatCard } from '../../components/ui/Primitives';

interface ExecutiveStats {
  students: {
    total: number;
    byStage: Array<{ stageNameAr: string; count: number }>;
    byGrade: Array<{ gradeNameAr: string; count: number }>;
    passedEntries: number;
    failedEntries: number;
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
  };
  admin: {
    staff: { teachersCount: number; employeesCount: number; totalStaff: number } | null;
    leavesCount: number;
    announcementsCount: number;
  };
}

function PastelStudyCornerSvg() {
  return (
    <svg viewBox="0 0 120 110" className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 select-none" aria-hidden="true">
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

const SUBJECT_BUBBLES = [
  'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  'bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300',
  'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
];

export function DashboardView() {
  const { user, school, academicYears, activeYearId, locale, setActiveNav, linkedChildren, selectedChildId } =
    useApp();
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

  const greetingText = isAr
    ? user.role === 'teacher'
      ? `أهلاً أستاذ ${user.fullName}`
      : `أهلاً، ${user.fullName}`
    : `Welcome, ${user.fullName}`;

  const greetingHeader = (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#1A1C22] dark:text-white tracking-tight">
          {greetingText}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {schoolName}
          {activeYearName ? ` · ${activeYearName}` : ''} · {ROLE_LABELS[user.role][locale]}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{monthLabel}</span>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => e.target.value && setDateFilter(e.target.value)}
          aria-label={isAr ? 'تغيير التاريخ' : 'Select date'}
          className="h-9 px-3.5 rounded-full bg-white dark:bg-[#1A1C22] border border-slate-200/80 dark:border-slate-700 text-xs font-semibold tabular-nums text-[#1A1C22] dark:text-slate-100 shadow-xs"
        />
      </div>
    </div>
  );

  const weekStrip = (
    <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-3 sm:p-4 shadow-xs">
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {weekDays.map((day) => {
          const active = day.iso === dateFilter;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setDateFilter(day.iso)}
              className={`py-2.5 px-1 rounded-full flex flex-col items-center justify-center gap-1 transition-all ${
                active
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-[#F7F7F5] dark:hover:bg-slate-800/70'
              }`}
            >
              <span className={`text-[10px] font-medium ${active ? 'opacity-80' : 'text-slate-400'}`}>
                {day.shortLabel}
              </span>
              <span className="text-xs sm:text-sm font-bold tabular-nums">{day.dayNum}</span>
              <span className="flex items-center gap-0.5">
                <span className={`w-1 h-1 rounded-full ${active ? 'bg-current opacity-80' : 'bg-slate-300 dark:bg-slate-600'}`} />
                <span className={`w-1 h-1 rounded-full ${active ? 'bg-current opacity-60' : 'bg-slate-200 dark:bg-slate-700'}`} />
              </span>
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
            icon: GraduationCap,
            bubble: SUBJECT_BUBBLES[1],
            title: isAr ? 'الطلاب والشعب الدراسية' : 'Students & Sections',
            metric: `${execData.students.total} ${isAr ? 'طالب' : 'students'}`,
            detail: execData.students.byStage.map((s) => `${s.stageNameAr}: ${s.count}`).join(' · ') || '—',
          },
          {
            nav: 'attendance' as const,
            icon: UserCheck,
            bubble: SUBJECT_BUBBLES[0],
            title: isAr ? 'الحضور والغياب اليومي' : 'Daily Attendance',
            metric: `${attRate}%`,
            detail: isAr
              ? `حاضر: ${execData.attendance.present} · غائب: ${execData.attendance.absent} · متأخر: ${execData.attendance.late}`
              : `Present: ${execData.attendance.present} · Absent: ${execData.attendance.absent} · Late: ${execData.attendance.late}`,
          },
          {
            nav: 'finance' as const,
            icon: Wallet,
            bubble: SUBJECT_BUBBLES[3],
            title: isAr ? 'الإيرادات والمصروفات' : 'Revenue & Expenses',
            metric: `${execData.finance.totalRevenue.toLocaleString()} د.ع`,
            detail: isAr
              ? `المصروفات والرواتب: ${(execData.finance.expenses + execData.finance.salariesPaid).toLocaleString()} د.ع`
              : `Expenses & Salaries: ${(execData.finance.expenses + execData.finance.salariesPaid).toLocaleString()} IQD`,
          },
          {
            nav: 'exams' as const,
            icon: Award,
            bubble: SUBJECT_BUBBLES[4],
            title: isAr ? 'نتائج الامتحانات' : 'Exam Results',
            metric: `${execData.students.passedEntries + execData.students.failedEntries} ${isAr ? 'قيد' : 'entries'}`,
            detail: isAr
              ? `ناجح: ${execData.students.passedEntries} · راسب: ${execData.students.failedEntries}`
              : `Pass: ${execData.students.passedEntries} · Fail: ${execData.students.failedEntries}`,
          },
          {
            nav: 'staff' as const,
            icon: Briefcase,
            bubble: SUBJECT_BUBBLES[2],
            title: isAr ? 'الكادر الوظيفي والإجازات' : 'Staff & Leaves',
            metric: `${execData.admin.staff?.totalStaff ?? 0} ${isAr ? 'موظف' : 'staff'}`,
            detail: isAr
              ? `مدرسون: ${execData.admin.staff?.teachersCount ?? 0} · إجازات مسجلة: ${execData.admin.leavesCount}`
              : `Teachers: ${execData.admin.staff?.teachersCount ?? 0} · Leaves: ${execData.admin.leavesCount}`,
          },
          {
            nav: 'communications' as const,
            icon: MessageSquare,
            bubble: SUBJECT_BUBBLES[1],
            title: isAr ? 'الإعلانات والوثائق الرسمية' : 'Notices & Official PDFs',
            metric: `${execData.admin.announcementsCount} ${isAr ? 'إعلان' : 'notices'}`,
            detail: isAr ? 'نشر التعميمات، متابعة الرسائل، وإصدار الكتب الرسمية' : 'Announcements and official letters',
          },
        ]
      : [];

    return (
      <div className="space-y-5">
        {greetingHeader}
        {weekStrip}

        {loading || !execData ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <>
            {/* Dual Pastel Hero Spotlights (Sage/Sand + Blush/Rose) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <section className="lg:col-span-7 pastel-sage-sand rounded-[28px] p-5 sm:p-6 flex items-center justify-between gap-4 border border-emerald-900/5 dark:border-white/5 shadow-xs">
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="text-xs font-semibold text-emerald-900/75 dark:text-emerald-200/80">
                    {isAr ? `الدوام اليومي · ${dateFilter}` : `Daily Operations · ${dateFilter}`}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#1A1C22] dark:text-white tracking-tight">
                    {isAr ? `نسبة الحضور ${attRate}%` : `${attRate}% Attendance Today`}
                  </h2>
                  <p className="text-xs text-[#1A1C22]/75 dark:text-slate-300 tabular-nums">
                    {isAr
                      ? `${execData.attendance.present} حاضر من أصل ${execData.attendance.totalMarked || execData.students.total} طالب`
                      : `${execData.attendance.present} present of ${execData.attendance.totalMarked || execData.students.total}`}
                  </p>
                  <div className="max-w-xs space-y-1.5">
                    <div className="h-2 w-full bg-white/70 dark:bg-black/30 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#161618] dark:bg-emerald-400 transition-all duration-300"
                        style={{ width: `${Math.min(100, attRate)}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveNav('attendance')}
                      className="w-10 h-10 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] flex items-center justify-center shadow-sm hover:opacity-90"
                      aria-label={isAr ? 'فتح كشف الحضور' : 'Open Attendance'}
                    >
                      <Play className="w-4 h-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveNav('attendance')}
                      className="h-10 px-4 rounded-full bg-white/85 dark:bg-black/30 text-[#1A1C22] dark:text-white text-xs font-bold"
                    >
                      {isAr ? 'كشف الحضور اليومي' : 'Attendance Sheet'}
                    </button>
                  </div>
                </div>
                <PastelStudyCornerSvg />
              </section>

              <section className="lg:col-span-5 pastel-blush-rose rounded-[28px] p-5 sm:p-6 flex flex-col justify-between gap-4 border border-rose-900/5 dark:border-white/5 shadow-xs">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 dark:bg-black/30 text-xs font-bold text-[#1A1C22] dark:text-white tabular-nums">
                    <span>{activeYearName || dateFilter}</span>
                  </div>
                  <h3 className="mt-3 text-lg sm:text-xl font-bold text-[#1A1C22] dark:text-white">
                    {isAr ? 'الوضع المالي والصندوق' : 'Financial Cashbox'}
                  </h3>
                  <div className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-[#1A1C22] dark:text-white">
                    {execData.finance.cashboxBalance.toLocaleString()} د.ع
                  </div>
                  <p className="mt-1 text-xs text-[#1A1C22]/75 dark:text-slate-300 tabular-nums">
                    {isAr
                      ? `المحصل: ${execData.finance.collectedTuition.toLocaleString()} · المتبقي: ${execData.finance.outstandingDebts.toLocaleString()} د.ع`
                      : `Collected: ${execData.finance.collectedTuition.toLocaleString()} · Due: ${execData.finance.outstandingDebts.toLocaleString()}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveNav('finance')}
                    className="h-10 px-4 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] text-xs font-bold"
                  >
                    {isAr ? 'الإدارة المالية' : 'Open Finance'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('students')}
                    className="h-10 px-4 rounded-full bg-white/80 dark:bg-black/30 text-[#1A1C22] dark:text-white text-xs font-bold"
                  >
                    {isAr ? `الطلاب (${execData.students.total})` : `Students (${execData.students.total})`}
                  </button>
                </div>
              </section>
            </div>

            {/* 4 Key StatCards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                label={isAr ? 'الطلاب الفعالون' : 'Active Students'}
                value={execData.students.total}
                subtext={execData.students.byStage[0]?.stageNameAr || '—'}
                tone="teal"
                icon={<Users className="w-4 h-4" />}
              />
              <StatCard
                label={isAr ? 'نسبة الحضور' : 'Attendance Rate'}
                value={`${attRate}%`}
                subtext={`${execData.attendance.present} ${isAr ? 'حاضر' : 'present'}`}
                tone="green"
                icon={<UserCheck className="w-4 h-4" />}
              />
              <StatCard
                label={isAr ? 'رصيد الصندوق' : 'Cashbox Balance'}
                value={`${execData.finance.cashboxBalance.toLocaleString()} د.ع`}
                subtext={`${isAr ? 'محصل:' : 'Collected:'} ${execData.finance.collectedTuition.toLocaleString()}`}
                tone="green"
                icon={<Wallet className="w-4 h-4" />}
              />
              <StatCard
                label={isAr ? 'الأقساط المتبقية' : 'Outstanding Tuition'}
                value={`${execData.finance.outstandingDebts.toLocaleString()} د.ع`}
                subtext={`${isAr ? 'الإيرادات:' : 'Revenue:'} ${execData.finance.totalRevenue.toLocaleString()}`}
                tone={execData.finance.outstandingDebts > 0 ? 'amber' : 'neutral'}
                icon={<TrendingUp className="w-4 h-4" />}
              />
            </div>

            {/* Quick Modules Timeline / List */}
            <section className="space-y-3">
              <h2 className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-white">
                {isAr ? 'ملخص الأقسام الإدارية والأكاديمية' : 'Departments & Modules Summary'}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {moduleCards.map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.nav}
                      type="button"
                      onClick={() => setActiveNav(row.nav)}
                      className="w-full text-start p-4 rounded-[22px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${row.bubble}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                            {row.title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {row.detail}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold tabular-nums text-[#1A1C22] dark:text-slate-100">
                          {row.metric}
                        </span>
                        <ChevronEnd className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 shadow-xs">
                <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100 mb-4">
                  توزيع الطلاب حسب الصفوف
                </h2>
                <SimpleBarChart
                  data={execData.students.byGrade.map((g) => ({ label: g.gradeNameAr, value: g.count }))}
                  unit="طالب"
                />
              </div>

              <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 shadow-xs">
                <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100 mb-4">
                  اتجاه الحضور والغياب (آخر 14 يوماً)
                </h2>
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
          </>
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
      <div className="space-y-5">
        {greetingHeader}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <>
            <section className="pastel-sage-sand rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-emerald-900/5 dark:border-white/5 shadow-xs">
              <div className="space-y-2.5 flex-1">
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
                className="h-11 px-5 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] text-xs font-bold shrink-0"
              >
                فتح السجل المالي
              </button>
            </section>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                label="الأقساط المحصلة"
                value={`${collected.toLocaleString()} د.ع`}
                tone="green"
                icon={<Wallet className="w-4 h-4" />}
              />
              <StatCard
                label="الديون والمتأخرات"
                value={`${due.toLocaleString()} د.ع`}
                tone={due > 0 ? 'amber' : 'neutral'}
                icon={<TrendingUp className="w-4 h-4" />}
              />
              <StatCard
                label="إجمالي الإيرادات"
                value={`${(financeSummary?.totalRevenue ?? 0).toLocaleString()} د.ع`}
                tone="teal"
                icon={<Award className="w-4 h-4" />}
              />
              <StatCard
                label="صافي الأرباح"
                value={`${(financeSummary?.netProfit ?? 0).toLocaleString()} د.ع`}
                tone={(financeSummary?.netProfit ?? 0) >= 0 ? 'green' : 'red'}
                icon={<TrendingUp className="w-4 h-4" />}
              />
            </div>

            <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] overflow-hidden shadow-xs">
              <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800">
                <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100">ملخص البنود المالية</h2>
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                <div className="px-5 py-3.5 flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">إجمالي الإيرادات (أقساط + إيرادات أخرى)</span>
                  <span className="font-bold tabular-nums">
                    {(financeSummary?.totalRevenue ?? 0).toLocaleString()} د.ع
                  </span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">المصروفات التشغيلية</span>
                  <span className="font-bold tabular-nums">
                    {(financeSummary?.expenses ?? 0).toLocaleString()} د.ع
                  </span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">الرواتب المصروفة</span>
                  <span className="font-bold tabular-nums">
                    {(financeSummary?.salariesPaid ?? 0).toLocaleString()} د.ع
                  </span>
                </div>
              </div>
            </section>
          </>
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
    <div className="space-y-5">
      {greetingHeader}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Today Class Pastel Hero Card (Screen 2 Sage-Sand) */}
          <section className="pastel-sage-sand rounded-[28px] p-5 sm:p-6 flex items-center justify-between gap-4 border border-emerald-900/5 dark:border-white/5 shadow-xs">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900/75 dark:text-emerald-200">
                <span>
                  {featuredSlot
                    ? `${featuredSlot.startTime} - ${featuredSlot.endTime}`
                    : dateFilter}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#1A1C22] dark:text-white truncate">
                {featuredSlot
                  ? featuredSlot.subjectNameAr || (isAr ? 'حصة دراسية' : 'Class Session')
                  : isAr
                    ? 'حصة اليوم الدراسي'
                    : "Today's Schedule"}
              </h2>
              <p className="text-xs text-[#1A1C22]/75 dark:text-slate-300">
                {featuredSlot
                  ? `${featuredSlot.gradeNameAr} · شعبة ${featuredSlot.sectionName}${
                      featuredSlot.roomName ? ` · ${featuredSlot.roomName}` : ''
                    }`
                  : selectedChild
                    ? `${selectedChild.fullName} · ${selectedChild.gradeNameAr}`
                    : `${daySlots.length} ${isAr ? 'حصص مجدولة' : 'lessons scheduled'}`}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveNav(user.role === 'teacher' ? 'attendance' : 'schedules')}
                  className="w-10 h-10 rounded-full bg-[#161618] text-white dark:bg-white dark:text-[#161618] flex items-center justify-center shadow-sm"
                  aria-label="Open"
                >
                  <Play className="w-4 h-4 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNav(user.role === 'teacher' ? 'attendance' : 'schedules')}
                  className="h-10 px-4 rounded-full bg-white/85 dark:bg-black/30 text-[#1A1C22] dark:text-white text-xs font-bold"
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
                  className="h-10 px-4 rounded-full bg-white/60 dark:bg-black/20 text-[#1A1C22] dark:text-white text-xs font-bold"
                >
                  {isAr ? `الواجبات (${homeworks.length})` : `Homework (${homeworks.length})`}
                </button>
              </div>
            </div>
            <PastelStudyCornerSvg />
          </section>

          {weekStrip}

          {/* Quick Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard
              label={user.role === 'teacher' ? 'حصص اليوم المختار' : 'حصص اليوم'}
              value={daySlots.length}
              subtext={`إجمالي الأسبوع: ${studentSlots.length}`}
              tone="teal"
              icon={<Calendar className="w-4 h-4" />}
            />
            <StatCard
              label="الواجبات المنشورة"
              value={homeworks.length}
              subtext={homeworks[0]?.title || 'لا توجد واجبات حالياً'}
              tone="amber"
              icon={<BookOpen className="w-4 h-4" />}
            />
            <StatCard
              label={user.role === 'parent' ? 'الأقساط والنتائج' : 'الدرجات والحضور'}
              value={user.role === 'teacher' ? 'إدخال الدرجات' : 'سجل التقييم'}
              subtext={user.role === 'parent' ? 'متابعة الدرجات والأقساط' : 'النتائج وسجل الغياب'}
              tone="green"
              icon={<Award className="w-4 h-4" />}
            />
          </div>

          {/* Day's Lessons Pastel Timeline Cards (Screen 3 style) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-white">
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
              <div className="p-6 rounded-[24px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400 shadow-xs">
                لا توجد حصص مجدولة في هذا اليوم. يمكنك اختيار يوم آخر من شريط الأسبوع أعلاه.
              </div>
            ) : (
              <div className="space-y-2.5">
                {daySlots.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="p-4 rounded-[22px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                          SUBJECT_BUBBLES[idx % SUBJECT_BUBBLES.length]
                        }`}
                      >
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                          {slot.subjectNameAr}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          {slot.gradeNameAr} ({slot.sectionName})
                          {slot.roomName ? ` · ${slot.roomName}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="px-3 py-1.5 rounded-full bg-[#F7F7F5] dark:bg-[#111216] text-xs font-bold tabular-nums text-[#1A1C22] dark:text-slate-200 shrink-0">
                      {slot.startTime} - {slot.endTime}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
