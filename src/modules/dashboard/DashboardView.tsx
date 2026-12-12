import React, { useEffect, useState } from 'react';
import { ROLE_LABELS } from '../../../shared/i18n';
import type { Homework, Student, TimetableSlot } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { LoadingSkeleton, SectionHeader, SimpleBarChart, StatCard } from '../../components/ui/Primitives';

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

export function DashboardView() {
  const { user, school, activeYearId, locale, setActiveNav, linkedChildren, selectedChildId } = useApp();
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().slice(0, 10));
  const [execData, setExecData] = useState<ExecutiveStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Role-specific lightweight state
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

  if (!user) return null;

  // Principal & Vice Admin Executive Dashboard
  if (user.role === 'principal' || user.role === 'vice_admin') {
    const attRate =
      execData && execData.attendance.totalMarked > 0
        ? Math.round((execData.attendance.present / execData.attendance.totalMarked) * 100)
        : 0;

    return (
      <div className="space-y-6">
        <SectionHeader
          title={locale === 'ar' ? 'لوحة تحكم إدارة المدرسة' : 'School Executive Dashboard'}
          subtitle={`${school?.schoolNameAr ?? 'مدرسة المتميزين'} · ${ROLE_LABELS[user.role][locale]}`}
          action={
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
            />
          }
        />

        {loading || !execData ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <>
            {/* Top 4 KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label={locale === 'ar' ? 'إجمالي الطلاب الفعالين' : 'Total Active Students'}
                value={execData.students.total}
                subtext={`${execData.students.byStage.map((s) => `${s.stageNameAr}: ${s.count}`).join(' · ') || '—'}`}
                tone="teal"
              />
              <StatCard
                label={locale === 'ar' ? 'الحضور اليومي' : 'Daily Attendance'}
                value={`${attRate}%`}
                subtext={`حاضر: ${execData.attendance.present} · غائب: ${execData.attendance.absent} · متأخر: ${execData.attendance.late}`}
                tone={attRate >= 85 || execData.attendance.totalMarked === 0 ? 'green' : 'amber'}
              />
              <StatCard
                label={locale === 'ar' ? 'رصيد الصندوق' : 'Cashbox Balance'}
                value={`${execData.finance.cashboxBalance.toLocaleString()} د.ع`}
                subtext={`أقساط محصلة: ${execData.finance.collectedTuition.toLocaleString()} د.ع`}
                tone="teal"
              />
              <StatCard
                label={locale === 'ar' ? 'الديون والمتأخرات' : 'Outstanding Tuition'}
                value={`${execData.finance.outstandingDebts.toLocaleString()} د.ع`}
                subtext={`الكادر: ${execData.admin.staff?.totalStaff ?? 0} · الإجازات: ${execData.admin.leavesCount}`}
                tone={execData.finance.outstandingDebts > 0 ? 'amber' : 'neutral'}
              />
            </div>

            {/* Financial & Academic Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
                  توزيع الطلاب حسب الصفوف
                </h2>
                <SimpleBarChart
                  data={execData.students.byGrade.map((g) => ({ label: g.gradeNameAr, value: g.count }))}
                  unit="طالب"
                />
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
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

            {/* Financial & Academic Summary Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="إجمالي الإيرادات"
                value={`${execData.finance.totalRevenue.toLocaleString()} د.ع`}
                tone="green"
              />
              <StatCard
                label="المصروفات التشغيلية"
                value={`${execData.finance.expenses.toLocaleString()} د.ع`}
                tone="neutral"
              />
              <StatCard
                label="الرواتب المصروفة"
                value={`${execData.finance.salariesPaid.toLocaleString()} د.ع`}
                tone="neutral"
              />
              <StatCard
                label="مؤشرات النجاح والرسوب (مواد)"
                value={`${execData.students.passedEntries} / ${execData.students.failedEntries}`}
                subtext="ناجح / راسب في الدرجات المسجلة"
                tone="teal"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  // Accountant Home
  if (user.role === 'accountant') {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="لوحة المحاسبة والمالية"
          subtitle="متابعة الأقساط الدراسية، الوصولات، الإيرادات والمصروفات، ورواتب الكادر"
          action={
            <button
              type="button"
              onClick={() => setActiveNav('finance')}
              className="px-4 py-2 rounded-lg bg-teal-800 text-white text-xs font-semibold"
            >
              فتح النظام المالي الكامل
            </button>
          }
        />
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="رصيد الصندوق الحالي"
              value={`${(financeSummary?.cashboxBalance ?? 0).toLocaleString()} د.ع`}
              tone="teal"
            />
            <StatCard
              label="الأقساط المحصلة"
              value={`${(financeSummary?.collectedTuition ?? 0).toLocaleString()} د.ع`}
              tone="green"
            />
            <StatCard
              label="الديون والمتأخرات"
              value={`${(financeSummary?.outstandingDebts ?? 0).toLocaleString()} د.ع`}
              tone="amber"
            />
            <StatCard
              label="صافي الأرباح"
              value={`${(financeSummary?.netProfit ?? 0).toLocaleString()} د.ع`}
              tone={(financeSummary?.netProfit ?? 0) >= 0 ? 'green' : 'red'}
            />
          </div>
        )}
      </div>
    );
  }

  // Teacher, Student & Parent Clean Home
  const selectedChild: Student | undefined =
    user.role === 'parent' ? linkedChildren.find((c) => c.id === selectedChildId) ?? linkedChildren[0] : linkedChildren[0];

  return (
    <div className="space-y-6">
      <SectionHeader
        title={
          user.role === 'teacher'
            ? `أهلاً أستاذ ${user.fullName}`
            : user.role === 'parent'
              ? `بوابة ولي الأمر · ${user.fullName}`
              : `بوابة الطالب · ${user.fullName}`
        }
        subtitle={
          selectedChild
            ? `${selectedChild.fullName} · ${selectedChild.gradeNameAr} - شعبة ${selectedChild.sectionName} · ${selectedChild.schoolCode}`
            : school?.schoolNameAr
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label={user.role === 'teacher' ? 'الحصص الأسبوعية المسندة' : 'الحصص الأسبوعية'}
            value={studentSlots.length}
            tone="teal"
          />
          <StatCard label="الواجبات المنشورة" value={homeworks.length} tone="neutral" />
          <div className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveNav('attendance')}
              className="px-4 py-2 rounded-lg bg-teal-800 text-white text-xs font-semibold"
            >
              {user.role === 'teacher' ? 'تسجيل الحضور' : 'سجل الحضور والغياب'}
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('exams')}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {user.role === 'teacher' ? 'إدخال الدرجات' : 'النتائج والدرجات'}
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('homework')}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              الواجبات المدرسية
            </button>
            {user.role === 'parent' && (
              <button
                type="button"
                onClick={() => setActiveNav('finance')}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                كشف الأقساط
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
