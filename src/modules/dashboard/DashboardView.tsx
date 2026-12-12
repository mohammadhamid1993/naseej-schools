import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  MessageSquare,
  Play,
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
    <svg
      viewBox="0 0 120 110"
      className="w-24 h-22 sm:w-28 sm:h-26 shrink-0 select-none pointer-events-none"
      aria-hidden="true"
    >
      <rect x="22" y="20" width="62" height="72" rx="14" fill="#FFFFFF" fillOpacity="0.65" />
      <rect x="30" y="32" width="38" height="7" rx="3.5" fill="#161618" fillOpacity="0.75" />
      <rect x="30" y="46" width="28" height="6" rx="3" fill="#161618" fillOpacity="0.35" />
      <circle cx="88" cy="30" r="15" fill="#F6C2DE" />
      <circle cx="88" cy="30" r="7" fill="#FFFFFF" fillOpacity="0.8" />
      <path d="M76 82 L94 48 L110 82 Z" fill="#9BC9F2" />
      <circle cx="38" cy="74" r="12" fill="#A6DFB6" />
      <path d="M33 74 L37 78 L44 70" stroke="#161618" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function getWeekDaysAround(dateIso: string, locale: 'ar' | 'en') {
  const base = new Date(`${dateIso}T12:00:00`);
  const dayOfWeek = base.getDay(); // 0=Sun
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
  const { user, school, activeYearId, locale, setActiveNav, linkedChildren, selectedChildId } = useApp();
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

  const ChevronEnd = locale === 'ar' ? ChevronLeft : ChevronRight;
  const ArrowEnd = locale === 'ar' ? ArrowLeft : ArrowRight;

  // Shared 7-Day Interactive Calendar Strip (Matches Screen 2 "Class Schedule")
  const WeekCalendarStrip = (
    <section className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[26px] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <h2 className="text-sm sm:text-base font-bold text-[#161618] dark:text-white">
          {locale === 'ar' ? 'التقويم المدرسي' : 'School Schedule'}
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{monthLabel}</span>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => e.target.value && setDateFilter(e.target.value)}
            aria-label={locale === 'ar' ? 'تغيير التاريخ' : 'Select date'}
            className="h-8 px-2.5 rounded-full bg-[#F4F4F6] dark:bg-[#111216] border border-black/[0.05] dark:border-white/10 text-[11px] font-semibold tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {weekDays.map((day) => {
          const active = day.iso === dateFilter;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setDateFilter(day.iso)}
              className={`py-2.5 px-1 rounded-full flex flex-col items-center justify-center gap-1 transition-all duration-150 ${
                active
                  ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-sm'
                  : 'bg-[#F7F7F5] dark:bg-[#111216] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className={`text-[10px] font-medium ${active ? 'opacity-80' : 'text-zinc-400'}`}>
                {day.shortLabel}
              </span>
              <span className="text-xs sm:text-sm font-bold tabular-nums">{day.dayNum}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  active ? 'bg-white/80 dark:bg-[#161618]/80' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </section>
  );

  // Principal & Vice Admin Mobile-First Adaptive Executive Dashboard
  if (user.role === 'principal' || user.role === 'vice_admin') {
    const attRate =
      execData && execData.attendance.totalMarked > 0
        ? Math.round((execData.attendance.present / execData.attendance.totalMarked) * 100)
        : 0;

    const quickModules = [
      {
        nav: 'students' as const,
        title: locale === 'ar' ? 'سجل الطلاب والشعب' : 'Students Directory',
        meta: `${execData?.students.total ?? 0} ${locale === 'ar' ? 'طالب فعال' : 'active students'} · ${execData?.students.byStage.length ?? 0} ${locale === 'ar' ? 'مراحل' : 'stages'}`,
        icon: GraduationCap,
        bubble: 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
      },
      {
        nav: 'attendance' as const,
        title: locale === 'ar' ? 'الحضور والغياب اليومي' : 'Daily Attendance',
        meta: `${locale === 'ar' ? 'حاضر' : 'Present'} ${execData?.attendance.present ?? 0} · ${locale === 'ar' ? 'غائب' : 'Absent'} ${execData?.attendance.absent ?? 0}`,
        icon: UserCheck,
        bubble: 'bg-[#E7F3FA] text-[#1D5E8C] dark:bg-sky-950/60 dark:text-sky-300',
      },
      {
        nav: 'finance' as const,
        title: locale === 'ar' ? 'الأقساط والصندوق المالي' : 'Tuition & Cashbox',
        meta: `${(execData?.finance.cashboxBalance ?? 0).toLocaleString()} د.ع · ${locale === 'ar' ? 'ديون' : 'Due'} ${(execData?.finance.outstandingDebts ?? 0).toLocaleString()}`,
        icon: Wallet,
        bubble: 'bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300',
      },
      {
        nav: 'exams' as const,
        title: locale === 'ar' ? 'الامتحانات والدرجات' : 'Exams & Grades',
        meta: `${locale === 'ar' ? 'ناجح' : 'Pass'} ${execData?.students.passedEntries ?? 0} · ${locale === 'ar' ? 'راسب' : 'Fail'} ${execData?.students.failedEntries ?? 0}`,
        icon: Award,
        bubble: 'bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300',
      },
      {
        nav: 'communications' as const,
        title: locale === 'ar' ? 'الإعلانات والرسائل' : 'Announcements',
        meta: `${execData?.admin.announcementsCount ?? 0} ${locale === 'ar' ? 'إعلان منشور' : 'published'} · ${locale === 'ar' ? 'الكادر' : 'Staff'} ${execData?.admin.staff?.totalStaff ?? 0}`,
        icon: MessageSquare,
        bubble: 'bg-[#FBF1DF] text-[#9A5D12] dark:bg-amber-950/60 dark:text-amber-300',
      },
      {
        nav: 'documents' as const,
        title: locale === 'ar' ? 'الشهادات والمستندات' : 'Official Documents',
        meta: locale === 'ar' ? 'بطاقات الدرجات ووثائق القيد والختم الرسمي' : 'Grade cards & enrollment PDFs',
        icon: FileText,
        bubble: 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
      },
    ];

    return (
      <div className="space-y-4 sm:space-y-5">
        {loading || !execData ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <>
            {/* Top Mobile-First Layout: Featured Pastel Hero + Week Calendar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
              {/* Featured Sage-Sand Showcase Card (Matches Screen 2 "Today Class") */}
              <div className="lg:col-span-7 pastel-sage-sand rounded-[28px] p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden border border-black/[0.04] dark:border-white/[0.07]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#161618]/75 dark:text-zinc-200/80">
                      {school?.schoolNameAr ?? 'مدرسة المتميزين الأهلية'} · {ROLE_LABELS[user.role][locale]}
                    </div>
                    <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-[#161618] dark:text-white leading-snug text-balance">
                      {locale === 'ar'
                        ? `نسبة الحضور ليوم ${dateFilter}`
                        : `Attendance Summary (${dateFilter})`}
                    </h1>
                    <div className="mt-1 text-xs font-medium text-[#161618]/75 dark:text-zinc-300 tabular-nums">
                      {locale === 'ar'
                        ? `${execData.attendance.present} حاضر من أصل ${execData.attendance.totalMarked || execData.students.total} طالب`
                        : `${execData.attendance.present} present out of ${execData.attendance.totalMarked || execData.students.total} students`}
                    </div>

                    {/* Progress Track (Matches Screen 2 "Step 06/10" Bar) */}
                    <div className="mt-4 max-w-xs">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#161618] dark:text-white mb-1.5 tabular-nums">
                        <span>{locale === 'ar' ? 'نسبة الالتزام اليومي' : 'Attendance Rate'}</span>
                        <span>{attRate}%</span>
                      </div>
                      <div className="h-2 w-full bg-black/10 dark:bg-white/15 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#161618] dark:bg-white rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(4, attRate))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <PastelStudyCornerSvg />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveNav('attendance')}
                    className="h-11 ps-1.5 pe-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-semibold flex items-center gap-2.5 transition-transform active:scale-95"
                  >
                    <span className="w-8 h-8 rounded-full bg-white/15 dark:bg-[#161618]/10 flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </span>
                    <span>{locale === 'ar' ? 'فتح كشف الحضور' : 'Open Attendance'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('students')}
                    className="h-11 px-4 rounded-full bg-white/80 hover:bg-white dark:bg-black/30 dark:hover:bg-black/45 text-[#161618] dark:text-white text-xs font-semibold transition-colors"
                  >
                    {locale === 'ar' ? `الطلاب (${execData.students.total})` : `Students (${execData.students.total})`}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-4">{WeekCalendarStrip}</div>
            </div>

            {/* 2-Column Mobile -> 4-Column Desktop KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                label={locale === 'ar' ? 'الطلاب الفعالون' : 'Active Students'}
                value={execData.students.total}
                subtext={execData.students.byStage.map((s) => `${s.stageNameAr}: ${s.count}`).join(' · ') || '—'}
                tone="teal"
                icon={<Users className="w-4 h-4" />}
              />
              <StatCard
                label={locale === 'ar' ? 'رصيد الصندوق' : 'Cashbox Balance'}
                value={`${execData.finance.cashboxBalance.toLocaleString()} د.ع`}
                subtext={`${locale === 'ar' ? 'محصل:' : 'Collected:'} ${execData.finance.collectedTuition.toLocaleString()}`}
                tone="green"
                icon={<Wallet className="w-4 h-4" />}
              />
              <StatCard
                label={locale === 'ar' ? 'الأقساط المتبقية' : 'Outstanding Tuition'}
                value={`${execData.finance.outstandingDebts.toLocaleString()} د.ع`}
                subtext={`${locale === 'ar' ? 'الكادر:' : 'Staff:'} ${execData.admin.staff?.totalStaff ?? 0} · ${locale === 'ar' ? 'إجازات:' : 'Leaves:'} ${execData.admin.leavesCount}`}
                tone={execData.finance.outstandingDebts > 0 ? 'amber' : 'neutral'}
                icon={<ClipboardList className="w-4 h-4" />}
              />
              <StatCard
                label={locale === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue'}
                value={`${execData.finance.totalRevenue.toLocaleString()} د.ع`}
                subtext={`${locale === 'ar' ? 'المصروفات:' : 'Expenses:'} ${(execData.finance.expenses + execData.finance.salariesPaid).toLocaleString()}`}
                tone="neutral"
                icon={<Award className="w-4 h-4" />}
              />
            </div>

            {/* Interactive Tap-List Modules ("الأقسام السريعة" - Matches Screen 3 "Last Lessons") */}
            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm sm:text-base font-bold text-[#161618] dark:text-white">
                  {locale === 'ar' ? 'الوصول السريع للأقسام' : 'Quick Modules'}
                </h2>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {locale === 'ar' ? `${quickModules.length} وحدات نشطة` : `${quickModules.length} modules`}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {quickModules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.nav}
                      type="button"
                      onClick={() => setActiveNav(mod.nav)}
                      className="w-full min-h-[68px] text-start bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-3.5 sm:p-4 flex items-center gap-3.5 hover:bg-zinc-50/90 dark:hover:bg-white/[0.03] active:scale-[0.99] transition-all"
                    >
                      <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${mod.bubble}`}>
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[#161618] dark:text-white truncate">{mod.title}</div>
                        <div className="mt-0.5 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                          {mod.meta}
                        </div>
                      </div>
                      <ChevronEnd className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              <div className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[26px] p-5">
                <h2 className="text-sm font-bold text-[#161618] dark:text-white mb-4">
                  توزيع الطلاب حسب الصفوف
                </h2>
                <SimpleBarChart
                  data={execData.students.byGrade.map((g) => ({ label: g.gradeNameAr, value: g.count }))}
                  unit="طالب"
                />
              </div>

              <div className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[26px] p-5">
                <h2 className="text-sm font-bold text-[#161618] dark:text-white mb-4">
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

  // Accountant Mobile-First Home
  if (user.role === 'accountant') {
    const collected = financeSummary?.collectedTuition ?? 0;
    const due = financeSummary?.outstandingDebts ?? 0;
    const collectRatio = collected + due > 0 ? Math.round((collected / (collected + due)) * 100) : 0;

    return (
      <div className="space-y-4 sm:space-y-5">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <>
            <div className="pastel-sage-sand rounded-[28px] p-5 sm:p-6 flex items-center justify-between gap-4 border border-black/[0.04] dark:border-white/[0.07]">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#161618]/75 dark:text-zinc-200/80">
                  لوحة المحاسبة والمالية · {school?.schoolNameAr}
                </div>
                <h1 className="mt-1.5 text-2xl font-bold text-[#161618] dark:text-white tabular-nums">
                  {(financeSummary?.cashboxBalance ?? 0).toLocaleString()} د.ع
                </h1>
                <p className="mt-1 text-xs text-[#161618]/75 dark:text-zinc-300">
                  نسبة تحصيل الأقساط الدراسية ({collectRatio}%)
                </p>
                <div className="mt-3 max-w-xs h-2 bg-black/10 dark:bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#161618] dark:bg-white rounded-full"
                    style={{ width: `${Math.min(100, Math.max(4, collectRatio))}%` }}
                  />
                </div>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setActiveNav('finance')}
                    className="h-11 ps-4 pe-4 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-semibold inline-flex items-center gap-2"
                  >
                    <span>فتح السجل المالي الكامل</span>
                    <ArrowEnd className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <PastelStudyCornerSvg />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                label="رصيد الصندوق"
                value={`${(financeSummary?.cashboxBalance ?? 0).toLocaleString()} د.ع`}
                tone="teal"
                icon={<Wallet className="w-4 h-4" />}
              />
              <StatCard
                label="الأقساط المحصلة"
                value={`${collected.toLocaleString()} د.ع`}
                tone="green"
                icon={<UserCheck className="w-4 h-4" />}
              />
              <StatCard
                label="الديون والمتأخرات"
                value={`${due.toLocaleString()} د.ع`}
                tone="amber"
                icon={<Clock className="w-4 h-4" />}
              />
              <StatCard
                label="صافي الأرباح"
                value={`${(financeSummary?.netProfit ?? 0).toLocaleString()} د.ع`}
                tone={(financeSummary?.netProfit ?? 0) >= 0 ? 'green' : 'red'}
                icon={<Award className="w-4 h-4" />}
              />
            </div>
          </>
        )}
      </div>
    );
  }

  // Teacher, Student & Parent Mobile-First Home (Matches Screen 2 & Screen 3 Directly!)
  const selectedChild: Student | undefined =
    user.role === 'parent' ? linkedChildren.find((c) => c.id === selectedChildId) ?? linkedChildren[0] : linkedChildren[0];

  const selectedDayOfWeek = new Date(`${dateFilter}T12:00:00`).getDay();
  const daySlots = studentSlots.filter((s) => s.dayOfWeek === selectedDayOfWeek);
  const featuredSlot = daySlots[0] ?? studentSlots[0] ?? null;

  const subjectBubbles = [
    'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
    'bg-[#E7F3FA] text-[#1D5E8C] dark:bg-sky-950/60 dark:text-sky-300',
    'bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300',
    'bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300',
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {/* Screen 3 Blush-Rose / Screen 2 Sage-Sand Featured Lesson Hero Card */}
            <div className="lg:col-span-7 pastel-blush-rose rounded-[28px] p-5 sm:p-6 flex flex-col justify-between border border-black/[0.04] dark:border-white/[0.07]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 dark:bg-black/30 text-[11px] font-bold text-[#161618] dark:text-white tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {featuredSlot
                        ? `${featuredSlot.startTime} - ${featuredSlot.endTime}`
                        : dateFilter}
                    </span>
                  </div>

                  <h1 className="mt-3 text-xl sm:text-2xl font-bold text-[#161618] dark:text-white leading-snug text-balance">
                    {featuredSlot
                      ? featuredSlot.subjectNameAr
                      : user.role === 'teacher'
                        ? `أهلاً أستاذ ${user.fullName}`
                        : selectedChild
                          ? selectedChild.fullName
                          : user.fullName}
                  </h1>

                  <p className="mt-1 text-xs font-medium text-[#161618]/75 dark:text-zinc-300">
                    {featuredSlot
                      ? `${featuredSlot.gradeNameAr} · شعبة ${featuredSlot.sectionName}${featuredSlot.roomName ? ` · ${featuredSlot.roomName}` : ''}`
                      : selectedChild
                        ? `${selectedChild.gradeNameAr} · شعبة ${selectedChild.sectionName} · ${selectedChild.schoolCode}`
                        : school?.schoolNameAr}
                  </p>
                </div>

                <PastelStudyCornerSvg />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNav(user.role === 'teacher' ? 'attendance' : 'schedules')}
                  className="h-11 ps-1.5 pe-4 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-semibold flex items-center gap-2 transition-transform active:scale-95"
                >
                  <span className="w-8 h-8 rounded-full bg-white/15 dark:bg-[#161618]/10 flex items-center justify-center">
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </span>
                  <span>{user.role === 'teacher' ? 'تسجيل الحضور' : 'عرض الجدول الأسبوعي'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNav('homework')}
                  className="h-11 px-4 rounded-full bg-white/85 dark:bg-black/30 text-[#161618] dark:text-white text-xs font-semibold"
                >
                  الواجبات ({homeworks.length})
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">{WeekCalendarStrip}</div>
          </div>

          {/* 2-Column Mobile KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
              subtext={homeworks[0]?.title || 'لا توجد واجبات جديدة'}
              tone="green"
              icon={<BookOpen className="w-4 h-4" />}
            />
            <button
              type="button"
              onClick={() => setActiveNav('exams')}
              className="text-start bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-4 sm:p-5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {user.role === 'teacher' ? 'إدخال الدرجات' : 'النتائج والدرجات'}
                </span>
                <span className="w-9 h-9 rounded-full bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2 text-sm font-bold text-[#161618] dark:text-white flex items-center gap-1">
                <span>فتح الدرجات</span>
                <ChevronEnd className="w-4 h-4" />
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveNav(user.role === 'parent' ? 'finance' : 'attendance')}
              className="text-start bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-4 sm:p-5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {user.role === 'parent' ? 'كشف الأقساط' : 'سجل الحضور'}
                </span>
                <span className="w-9 h-9 rounded-full bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300 flex items-center justify-center">
                  {user.role === 'parent' ? <Wallet className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                </span>
              </div>
              <div className="mt-2 text-sm font-bold text-[#161618] dark:text-white flex items-center gap-1">
                <span>عرض التفاصيل</span>
                <ChevronEnd className="w-4 h-4" />
              </div>
            </button>
          </div>

          {/* Screen 3 Style Class List / Recent Lessons */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-bold text-[#161618] dark:text-white">
                {locale === 'ar' ? 'حصص اليوم المختار' : "Day's Lessons"}
              </h2>
              <button
                type="button"
                onClick={() => setActiveNav('schedules')}
                className="text-xs font-semibold text-zinc-500 hover:text-[#161618] dark:hover:text-white"
              >
                {locale === 'ar' ? 'الجدول الكامل' : 'Full Schedule'}
              </button>
            </div>

            {daySlots.length === 0 ? (
              <div className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-6 text-center text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                لا توجد حصص مجدولة في هذا اليوم. يمكنك اختيار يوم آخر من شريط الأسبوع أعلاه.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {daySlots.map((slot, idx) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveNav('schedules')}
                    className="w-full min-h-[68px] text-start bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-3.5 sm:p-4 flex items-center gap-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <span
                      className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                        subjectBubbles[idx % subjectBubbles.length]
                      }`}
                    >
                      <BookOpen className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-[#161618] dark:text-white truncate">
                        {slot.subjectNameAr}
                      </div>
                      <div className="mt-0.5 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                        {slot.startTime} - {slot.endTime} · {slot.gradeNameAr} ({slot.sectionName})
                      </div>
                    </div>
                    <ChevronEnd className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
