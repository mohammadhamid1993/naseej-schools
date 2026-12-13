import React, { useCallback, useEffect, useState } from 'react';
import { hasPermission } from '../../../shared/permissions';
import type { FinancialLedgerEntry, SalaryRecord, Student, TuitionPlan } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import {
  Badge,
  EmptyState,
  LoadingSkeleton,
  Modal,
  SectionHeader,
  SimpleBarChart,
  StatCard,
} from '../../components/ui/Primitives';

interface FinanceReportResponse {
  summary: {
    collectedTuition: number;
    otherRevenue: number;
    totalRevenue: number;
    totalExpenses: number;
    totalSalariesPaid: number;
    totalOutflow: number;
    netProfit: number;
    totalExpectedNet: number;
    outstandingDebts: number;
    cashboxBalance: number;
  };
  monthlySeries: Array<{ month: string; revenue: number; expense: number }>;
}

export function FinanceView() {
  const { user, activeYearId, selectedChildId, setActiveNav, openStudentOverview, showToast } = useApp();
  const canManage = user ? hasPermission(user.role, 'finance.manage') : false;
  const canReports = user ? hasPermission(user.role, 'finance.view_reports') : false;

  const [tab, setTab] = useState<'tuition' | 'ledger' | 'salaries' | 'reports'>('tuition');
  const [plans, setPlans] = useState<TuitionPlan[]>([]);
  const [ledger, setLedger] = useState<FinancialLedgerEntry[]>([]);
  const [salaries, setSalaries] = useState<SalaryRecord[]>([]);
  const [report, setReport] = useState<FinanceReportResponse | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  const [tuitionFilter, setTuitionFilter] = useState<'all' | 'overdue' | 'paid'>('all');
  const [tuitionSearch, setTuitionSearch] = useState('');
  const [sortOverdueFirst, setSortOverdueFirst] = useState(true);
  const [sendingReminders, setSendingReminders] = useState(false);

  const [salaryMonth, setSalaryMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Modals
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    studentId: 0,
    totalAmount: 1500000,
    discountAmount: 0,
    discountReason: '',
    notes: '',
  });

  const [showPayModal, setShowPayModal] = useState(false);
  const [payForm, setPayForm] = useState({
    studentId: 0,
    amount: 500000,
    entryDate: new Date().toISOString().slice(0, 10),
    description: '',
    idempotencyKey: '',
  });

  const [showEntryModal, setShowEntryModal] = useState(false);
  const [entryForm, setEntryForm] = useState({
    entryType: 'expense' as 'other_revenue' | 'expense',
    category: 'مستلزمات تشغيلية',
    amount: 0,
    beneficiary: '',
    description: '',
    entryDate: new Date().toISOString().slice(0, 10),
  });

  const [reverseTarget, setReverseTarget] = useState<FinancialLedgerEntry | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const [paySalaryTarget, setPaySalaryTarget] = useState<SalaryRecord | null>(null);
  const [salaryPayAmount, setSalaryPayAmount] = useState(0);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, lRes] = await Promise.all([
        apiFetch<{ plans: TuitionPlan[] }>(`/api/finance/tuition?academicYearId=${activeYearId}`),
        apiFetch<{ entries: FinancialLedgerEntry[] }>(`/api/finance/ledger?academicYearId=${activeYearId}`),
      ]);
      setPlans(tRes.plans);
      setLedger(lRes.entries);

      if (canManage || canReports) {
        const [salRes, repRes, stuRes] = await Promise.all([
          apiFetch<{ salaries: SalaryRecord[] }>(
            `/api/finance/salaries?academicYearId=${activeYearId}&month=${salaryMonth}`
          ),
          apiFetch<FinanceReportResponse>(`/api/finance/reports?academicYearId=${activeYearId}`),
          apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}`),
        ]);
        setSalaries(salRes.salaries);
        setReport(repRes);
        setStudents(stuRes.students);
        if (stuRes.students.length > 0) {
          setPlanForm((p) => ({ ...p, studentId: p.studentId || stuRes.students[0].id }));
          setPayForm((p) => ({ ...p, studentId: p.studentId || stuRes.students[0].id }));
        }
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل البيانات المالية');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canManage, canReports, salaryMonth, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSaveTuitionPlan(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/finance/tuition', {
        method: 'POST',
        body: JSON.stringify({ ...planForm, academicYearId: activeYearId }),
      });
      setShowPlanModal(false);
      await loadAll();
      showToast('success', 'تم تحديد القسط والخصم للطالب');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر الحفظ');
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    try {
      const key = payForm.idempotencyKey || `${payForm.studentId}-${Date.now()}`;
      const res = await apiFetch<{ receiptNumber: string }>('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({ ...payForm, idempotencyKey: key, academicYearId: activeYearId }),
      });
      setShowPayModal(false);
      setPayForm((p) => ({ ...p, description: '', idempotencyKey: '' }));
      await loadAll();
      showToast('success', `تم تسجيل الدفعة وإصدار الوصل رقم ${res.receiptNumber}`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تسجيل الدفعة');
    }
  }

  async function handleRecordEntry(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/finance/entries', {
        method: 'POST',
        body: JSON.stringify({
          ...entryForm,
          academicYearId: activeYearId,
          idempotencyKey: `${entryForm.entryType}-${Date.now()}`,
        }),
      });
      setShowEntryModal(false);
      setEntryForm((p) => ({ ...p, amount: 0, beneficiary: '', description: '' }));
      await loadAll();
      showToast('success', 'تم قيد العملية المالية في الصندوق');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل القيد المالي');
    }
  }

  async function handleReverseEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget) return;
    try {
      await apiFetch(`/api/finance/ledger/${reverseTarget.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reverseReason }),
      });
      setReverseTarget(null);
      setReverseReason('');
      await loadAll();
      showToast('success', 'تم عكس القيد المالي أصولياً وحفظه في سجل العمليات');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل عكس القيد');
    }
  }

  async function handleGenerateSalaries() {
    try {
      await apiFetch('/api/finance/salaries/generate', {
        method: 'POST',
        body: JSON.stringify({ academicYearId: activeYearId, salaryMonth }),
      });
      await loadAll();
      showToast('success', `تم تجهيز مستحقات الرواتب لشهر ${salaryMonth}`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل تجهيز الرواتب');
    }
  }

  async function handlePaySalary(e: React.FormEvent) {
    e.preventDefault();
    if (!paySalaryTarget) return;
    try {
      await apiFetch(`/api/finance/salaries/${paySalaryTarget.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount: salaryPayAmount }),
      });
      setPaySalaryTarget(null);
      await loadAll();
      showToast('success', 'تم صرف الراتب وقيده في الصندوق');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل صرف الراتب');
    }
  }

  async function handleSendInAppReminders(studentIds: number[]) {
    if (studentIds.length === 0) return;
    setSendingReminders(true);
    try {
      const res = await apiFetch<{ notifiedStudents: number }>('/api/finance/tuition-reminders', {
        method: 'POST',
        body: JSON.stringify({ academicYearId: activeYearId, studentIds }),
      });
      showToast('success', `تم إرسال تنبيه داخلي داخل التطبيق لـ ${res.notifiedStudents} طالب وأولياء أمورهم`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر إرسال التنبيهات');
    } finally {
      setSendingReminders(false);
    }
  }

  const roleScopedPlans =
    user?.role === 'parent' && selectedChildId
      ? plans.filter((p) => p.studentId === selectedChildId)
      : plans;

  const visiblePlans = roleScopedPlans
    .filter((p) => {
      if (tuitionFilter === 'overdue' && p.remainingAmount <= 0) return false;
      if (tuitionFilter === 'paid' && p.remainingAmount > 0) return false;
      if (tuitionSearch.trim()) {
        const q = tuitionSearch.trim().toLowerCase();
        return (
          (p.studentName || '').toLowerCase().includes(q) ||
          (p.schoolCode || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => (sortOverdueFirst ? b.remainingAmount - a.remainingAmount : 0));

  const overdueStudentIds = visiblePlans.filter((p) => p.remainingAmount > 0).map((p) => p.studentId);

  const visibleLedger =
    user?.role === 'parent' && selectedChildId
      ? ledger.filter((l) => l.studentId === selectedChildId)
      : ledger;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="الإدارة المالية والمحاسبية"
        subtitle="الأقساط الدراسية، الوصولات، الإيرادات والمصروفات، الرواتب، الصندوق، وعكس القيود المحاسبية"
        action={
          canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPayForm((p) => ({ ...p, idempotencyKey: `pay-${Date.now()}` }));
                  setShowPayModal(true);
                }}
                className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
              >
                قبض قسط وإصدار وصل
              </button>
              <button
                type="button"
                onClick={() => setShowPlanModal(true)}
                className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                تحديد قسط / خصم
              </button>
              <button
                type="button"
                onClick={() => setShowEntryModal(true)}
                className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                إيراد / مصروف تشغيلي
              </button>
            </div>
          )
        }
      />

      {canReports && report && (
        <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="رصيد الصندوق الحالي"
            value={`${report.summary.cashboxBalance.toLocaleString()} د.ع`}
            subtext={`المتوقع: ${report.summary.totalExpectedNet.toLocaleString()} د.ع`}
            tone="teal"
          />
          <StatCard
            label="الأقساط المحصلة"
            value={`${report.summary.collectedTuition.toLocaleString()} د.ع`}
            tone="green"
          />
          <StatCard
            label="الديون والمتأخرات"
            value={`${report.summary.outstandingDebts.toLocaleString()} د.ع`}
            tone={report.summary.outstandingDebts > 0 ? 'amber' : 'neutral'}
          />
          <StatCard
            label="صافي الأرباح (P&L)"
            value={`${report.summary.netProfit.toLocaleString()} د.ع`}
            tone={report.summary.netProfit >= 0 ? 'green' : 'red'}
          />
        </div>
      )}

      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full shadow-xs">
          <button
            type="button"
            onClick={() => setTab('tuition')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'tuition'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            الأقساط والذمم
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'ledger'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            سجل الصندوق والوصولات
          </button>
          {canReports && (
            <>
              <button
                type="button"
                onClick={() => setTab('salaries')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  tab === 'salaries'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                رواتب الكادر
              </button>
              <button
                type="button"
                onClick={() => setTab('reports')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  tab === 'reports'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                الأرباح والخسائر
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={5} />
        </div>
      ) : tab === 'tuition' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5">
          {(canManage || canReports) && (
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTuitionFilter('all')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    tuitionFilter === 'all'
                      ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] border-transparent'
                      : 'bg-white dark:bg-[#1A1C22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  الكل ({roleScopedPlans.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTuitionFilter('overdue')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    tuitionFilter === 'overdue'
                      ? 'bg-amber-700 text-white border-amber-700'
                      : 'bg-white dark:bg-[#1A1C22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  المتأخرون ({roleScopedPlans.filter((p) => p.remainingAmount > 0).length})
                </button>
                <button
                  type="button"
                  onClick={() => setTuitionFilter('paid')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    tuitionFilter === 'paid'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-[#1A1C22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  المسددون ({roleScopedPlans.filter((p) => p.remainingAmount <= 0).length})
                </button>
                <button
                  type="button"
                  onClick={() => setSortOverdueFirst((v) => !v)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-slate-600 dark:text-slate-300"
                >
                  {sortOverdueFirst ? 'ترتيب: الأعلى متبقياً' : 'ترتيب افتراضي'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={tuitionSearch}
                  onChange={(e) => setTuitionSearch(e.target.value)}
                  placeholder="بحث باسم الطالب أو الرقم..."
                  className="h-9 px-3 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs"
                />
                {canManage && overdueStudentIds.length > 0 && (
                  <button
                    type="button"
                    disabled={sendingReminders}
                    onClick={() => handleSendInAppReminders(overdueStudentIds)}
                    className="h-9 px-3.5 rounded-full bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {sendingReminders
                      ? 'جاري الإرسال...'
                      : `إرسال تنبيه داخلي للمتأخرين (${overdueStudentIds.length})`}
                  </button>
                )}
              </div>
            </div>
          )}

          {visiblePlans.length === 0 ? (
            <EmptyState title="لا توجد خطط أقساط مطابقة" />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="text-start py-3 px-4">الرقم المدرسي</th>
                      <th className="text-start py-3 px-4">اسم الطالب</th>
                      <th className="text-end py-3 px-4">القسط الكلي</th>
                      <th className="text-end py-3 px-4">الخصم</th>
                      <th className="text-end py-3 px-4">الصافي</th>
                      <th className="text-end py-3 px-4">المدفوع</th>
                      <th className="text-end py-3 px-4">المتبقي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {visiblePlans.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-mono tabular-nums">{p.schoolCode}</td>
                        <td className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => openStudentOverview(p.studentId)}
                            className="hover:underline text-start"
                          >
                            {p.studentName}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-end tabular-nums">{p.totalAmount.toLocaleString()}</td>
                        <td className="py-3 px-4 text-end tabular-nums text-slate-500">
                          {p.discountAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-end tabular-nums font-medium">{p.netAmount.toLocaleString()}</td>
                        <td className="py-3 px-4 text-end tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                          {p.paidAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-end tabular-nums font-bold text-amber-700 dark:text-amber-400">
                          {p.remainingAmount.toLocaleString()} د.ع
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Stack */}
              <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
                {visiblePlans.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openStudentOverview(p.studentId)}
                        className="text-sm font-bold text-start truncate hover:underline"
                      >
                        {p.studentName}
                      </button>
                      <Badge tone={p.remainingAmount > 0 ? 'amber' : 'green'}>
                        {p.remainingAmount > 0 ? 'بذمة' : 'مسدد'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#F7F7F5] dark:bg-[#111216] p-2.5 rounded-xl">
                      <div>
                        <div className="text-[10px] text-slate-500">الصافي</div>
                        <div className="font-bold tabular-nums">{p.netAmount.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400">المدفوع</div>
                        <div className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {p.paidAmount.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-amber-700 dark:text-amber-400">المتبقي</div>
                        <div className="font-bold tabular-nums text-amber-700 dark:text-amber-400">
                          {p.remainingAmount.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : tab === 'ledger' ? (
        visibleLedger.length === 0 ? (
          <EmptyState title="لا توجد عمليات مالية مقيدة بعد" />
        ) : (
          <>
            <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-start py-3 px-4">التاريخ</th>
                    <th className="text-start py-3 px-4">رقم الوصل</th>
                    <th className="text-start py-3 px-4">التصنيف والبيان</th>
                    <th className="text-start py-3 px-4">الجهة / المستفيد</th>
                    <th className="text-end py-3 px-4">المبلغ</th>
                    <th className="text-start py-3 px-4">الحالة</th>
                    {canManage && <th className="text-end py-3 px-4">إجراء</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {visibleLedger.map((entry) => (
                    <tr key={entry.id} className={entry.status === 'reversed' ? 'opacity-60' : ''}>
                      <td className="py-3 px-4 tabular-nums">{entry.entryDate}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{entry.receiptNumber || `#${entry.id}`}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold">{entry.category}</div>
                        <div className="text-slate-500">{entry.description}</div>
                      </td>
                      <td className="py-3 px-4">{entry.beneficiary}</td>
                      <td
                        className={`py-3 px-4 text-end tabular-nums font-bold ${
                          entry.direction === 'in'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {entry.direction === 'in' ? '+' : '-'}
                        {entry.amount.toLocaleString()} د.ع
                      </td>
                      <td className="py-3 px-4">
                        {entry.status === 'reversed' ? `معكوس (${entry.reversalReason})` : 'معتمد'}
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-end">
                          <div className="flex items-center justify-end gap-2">
                            {entry.receiptNumber && (
                              <button
                                type="button"
                                onClick={() => setActiveNav('documents')}
                                className="text-teal-800 dark:text-teal-400 hover:underline"
                              >
                                طباعة
                              </button>
                            )}
                            {entry.status === 'approved' && entry.entryType !== 'reversal' && (
                              <button
                                type="button"
                                onClick={() => setReverseTarget(entry)}
                                className="text-rose-700 dark:text-rose-400 hover:underline"
                              >
                                عكس القيد
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
              {visibleLedger.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-1.5 shadow-xs ${
                    entry.status === 'reversed' ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{entry.beneficiary}</span>
                    <span
                      className={`font-bold tabular-nums ${
                        entry.direction === 'in'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {entry.direction === 'in' ? '+' : '-'}
                      {entry.amount.toLocaleString()} د.ع
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{entry.category}</span>
                    <span className="font-mono tabular-nums">{entry.receiptNumber || `#${entry.id}`} · {entry.entryDate}</span>
                  </div>
                  {canManage && (
                    <div className="flex items-center justify-end gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                      {entry.receiptNumber && (
                        <button
                          type="button"
                          onClick={() => setActiveNav('documents')}
                          className="text-teal-800 dark:text-teal-400 font-semibold"
                        >
                          طباعة الوصل
                        </button>
                      )}
                      {entry.status === 'approved' && entry.entryType !== 'reversal' && (
                        <button
                          type="button"
                          onClick={() => setReverseTarget(entry)}
                          className="text-rose-700 dark:text-rose-400 font-semibold"
                        >
                          عكس القيد
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )
      ) : tab === 'salaries' && canReports ? (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="shrink-0 flex items-center justify-between gap-3">
            <input
              type="month"
              value={salaryMonth}
              onChange={(e) => setSalaryMonth(e.target.value)}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
            />
            {canManage && (
              <button
                type="button"
                onClick={handleGenerateSalaries}
                className="px-4 py-2 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-xs font-semibold"
              >
                احتساب مستحقات رواتب الشهر
              </button>
            )}
          </div>
          {salaries.length === 0 ? (
            <EmptyState title="لم يتم توليد كشف رواتب لهذا الشهر بعد" />
          ) : (
            <>
              <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="text-start py-3 px-4">الموظف</th>
                      <th className="text-start py-3 px-4">العنوان الوظيفي</th>
                      <th className="text-end py-3 px-4">المستحق</th>
                      <th className="text-end py-3 px-4">المصروف</th>
                      <th className="text-end py-3 px-4">المتبقي</th>
                      {canManage && <th className="text-end py-3 px-4">صرف</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {salaries.map((sr) => (
                      <tr key={sr.id}>
                        <td className="py-3 px-4 font-semibold">{sr.staffName}</td>
                        <td className="py-3 px-4 text-slate-500">{sr.jobTitle}</td>
                        <td className="py-3 px-4 text-end tabular-nums">{sr.dueAmount.toLocaleString()}</td>
                        <td className="py-3 px-4 text-end tabular-nums text-emerald-700 dark:text-emerald-400">
                          {sr.paidAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-end tabular-nums font-bold">
                          {sr.remainingAmount.toLocaleString()} د.ع
                        </td>
                        {canManage && (
                          <td className="py-3 px-4 text-end">
                            {sr.remainingAmount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPaySalaryTarget(sr);
                                  setSalaryPayAmount(sr.remainingAmount);
                                }}
                                className="px-3 py-1 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-xs font-medium"
                              >
                                صرف راتب
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
                {salaries.map((sr) => (
                  <div
                    key={sr.id}
                    className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm">{sr.staffName}</div>
                        <div className="text-[11px] text-slate-500">{sr.jobTitle}</div>
                      </div>
                      {canManage && sr.remainingAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaySalaryTarget(sr);
                            setSalaryPayAmount(sr.remainingAmount);
                          }}
                          className="min-h-[38px] px-3.5 rounded-full bg-teal-800 text-white text-xs font-bold shrink-0"
                        >
                          صرف راتب
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#F7F7F5] dark:bg-[#111216] p-2 rounded-xl tabular-nums">
                      <div>
                        <div className="text-[10px] text-slate-500">المستحق</div>
                        <div className="font-bold">{sr.dueAmount.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-emerald-700">المصروف</div>
                        <div className="font-bold text-emerald-700">{sr.paidAmount.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-amber-700">المتبقي</div>
                        <div className="font-bold text-amber-700">{sr.remainingAmount.toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        report && (
          <div className="flex-1 min-h-0 flex flex-col gap-4 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 shadow-xs">
            <h2 className="shrink-0 text-base font-bold">التقرير المالي الشهري (الإيرادات مقابل المصروفات)</h2>
            <div className="flex-1 min-h-0 overflow-y-auto pe-1">
              <SimpleBarChart
                data={report.monthlySeries.map((m) => ({
                  label: m.month,
                  value: m.revenue,
                  secondaryValue: m.expense,
                }))}
                unit="د.ع"
              />
            </div>
          </div>
        )
      )}

      {/* Modals */}
      <Modal open={showPlanModal} onClose={() => setShowPlanModal(false)} title="تحديد القسط الدراسي والخصم">
        <form onSubmit={handleSaveTuitionPlan} className="space-y-4">
          <select
            value={planForm.studentId}
            onChange={(e) => setPlanForm({ ...planForm, studentId: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.schoolCode})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">القسط الكلي (د.ع)</label>
              <input
                type="number"
                required
                min={0}
                value={planForm.totalAmount}
                onChange={(e) => setPlanForm({ ...planForm, totalAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">مبلغ الخصم / الإعفاء</label>
              <input
                type="number"
                min={0}
                value={planForm.discountAmount}
                onChange={(e) => setPlanForm({ ...planForm, discountAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
          </div>
          <input
            type="text"
            placeholder="سبب الخصم (مثال: أخوة / تفوق)"
            value={planForm.discountReason}
            onChange={(e) => setPlanForm({ ...planForm, discountReason: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-sm font-semibold">
            حفظ القسط الدراسي
          </button>
        </form>
      </Modal>

      <Modal open={showPayModal} onClose={() => setShowPayModal(false)} title="استلام دفعة قسط وإصدار وصل">
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <select
            value={payForm.studentId}
            onChange={(e) => setPayForm({ ...payForm, studentId: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.schoolCode})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              min={1}
              placeholder="المبلغ (د.ع)"
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="date"
              value={payForm.entryDate}
              onChange={(e) => setPayForm({ ...payForm, entryDate: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <input
            type="text"
            placeholder="ملاحظة / رقم القسط"
            value={payForm.description}
            onChange={(e) => setPayForm({ ...payForm, description: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-sm font-semibold">
            تأكيد القبض وإصدار الوصل
          </button>
        </form>
      </Modal>

      <Modal open={showEntryModal} onClose={() => setShowEntryModal(false)} title="قيد إيراد أو مصروف تشغيلي">
        <form onSubmit={handleRecordEntry} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={entryForm.entryType}
              onChange={(e) =>
                setEntryForm({ ...entryForm, entryType: e.target.value as 'other_revenue' | 'expense' })
              }
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="expense">مصروف تشغيلي (صرف)</option>
              <option value="other_revenue">إيراد آخر (قبض)</option>
            </select>
            <input
              type="date"
              value={entryForm.entryDate}
              onChange={(e) => setEntryForm({ ...entryForm, entryDate: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <input
            type="text"
            required
            placeholder="التصنيف (كهرباء، صيانة، قرطاسية، رسوم تسجيل...)"
            value={entryForm.category}
            onChange={(e) => setEntryForm({ ...entryForm, category: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              min={1}
              placeholder="المبلغ (د.ع)"
              value={entryForm.amount || ''}
              onChange={(e) => setEntryForm({ ...entryForm, amount: Number(e.target.value) })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="text"
              placeholder="الجهة المستفيدة"
              value={entryForm.beneficiary}
              onChange={(e) => setEntryForm({ ...entryForm, beneficiary: e.target.value })}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="التفاصيل"
            value={entryForm.description}
            onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-sm font-semibold">
            حفظ القيد المالي
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title={`عكس القيد المالي #${reverseTarget?.id ?? ''}`}
      >
        <form onSubmit={handleReverseEntry} className="space-y-4">
          <p className="text-xs text-slate-500">
            لا يسمح النظام المحاسبي بحذف القيود المعتمدة. سيتم إنشاء قيد عكسي مقابل وتوثيق السبب في سجل
            العمليات.
          </p>
          <input
            type="text"
            required
            minLength={3}
            placeholder="سبب عكس العملية (إلزامي) *"
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold">
            تأكيد عكس العملية
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(paySalaryTarget)}
        onClose={() => setPaySalaryTarget(null)}
        title={`صرف راتب · ${paySalaryTarget?.staffName ?? ''}`}
      >
        <form onSubmit={handlePaySalary} className="space-y-4">
          <input
            type="number"
            required
            min={1}
            max={paySalaryTarget?.remainingAmount}
            value={salaryPayAmount}
            onChange={(e) => setSalaryPayAmount(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
          />
          <button type="submit" className="w-full py-2.5 rounded-md bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 text-white text-sm font-semibold">
            تأكيد صرف الراتب
          </button>
        </form>
      </Modal>
    </div>
  );
}
