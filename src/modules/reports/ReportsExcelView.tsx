import React, { useState } from 'react';
import { Download, Printer, Upload } from 'lucide-react';
import type { FinancialLedgerEntry, StaffProfile, Student, TuitionPlan } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { exportRowsToExcel, parseExcelFile } from '../../lib/excel';
import { SectionHeader } from '../../components/ui/Primitives';

interface ValidationPreview {
  importType: 'students' | 'staff';
  totalRows: number;
  validRows: Array<Record<string, unknown>>;
  errors: Array<{ row: number; message: string }>;
}

export function ReportsExcelView() {
  const { activeYearId, showToast } = useApp();
  const [importType, setImportType] = useState<'students' | 'staff'>('students');
  const [preview, setPreview] = useState<ValidationPreview | null>(null);
  const [committing, setCommitting] = useState(false);

  async function handleExportStudents() {
    const res = await apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}`);
    exportRowsToExcel(
      res.students.map((s) => ({
        الرقم_المدرسي: s.schoolCode,
        الاسم_الكامل: s.fullName,
        الصف: s.gradeNameAr,
        الشعبة: s.sectionName,
        الحالة: s.status,
        ولي_الأمر: s.parentNames || '',
        الهاتف: s.parentPhones || s.phone || '',
      })),
      'Students',
      `naseej-students-${activeYearId}.xlsx`
    );
    showToast('success', 'تم تصدير ملف الطلاب بصيغة Excel');
  }

  async function handleExportStaff() {
    const res = await apiFetch<{ staff: StaffProfile[] }>('/api/staff');
    exportRowsToExcel(
      res.staff.map((st) => ({
        الاسم: st.fullName,
        الهاتف: st.phone,
        المسمى_الوظيفي: st.jobTitle,
        التخصص: st.specialty || '',
        الراتب_الأساسي: st.baseSalary,
        الحالة: st.status,
      })),
      'Staff',
      'naseej-staff.xlsx'
    );
    showToast('success', 'تم تصدير ملف الكادر بصيغة Excel');
  }

  async function handleExportFinance() {
    const [tRes, lRes] = await Promise.all([
      apiFetch<{ plans: TuitionPlan[] }>(`/api/finance/tuition?academicYearId=${activeYearId}`),
      apiFetch<{ entries: FinancialLedgerEntry[] }>(`/api/finance/ledger?academicYearId=${activeYearId}`),
    ]);
    exportRowsToExcel(
      tRes.plans.map((p) => ({
        الرقم_المدرسي: p.schoolCode,
        الطالب: p.studentName,
        القسط_الكلي: p.totalAmount,
        الخصم: p.discountAmount,
        الصافي: p.netAmount,
        المدفوع: p.paidAmount,
        المتبقي: p.remainingAmount,
      })),
      'Tuition',
      `naseej-tuition-${activeYearId}.xlsx`
    );
    exportRowsToExcel(
      lRes.entries.map((e) => ({
        التاريخ: e.entryDate,
        الرقم_المرجعي: e.receiptNumber || e.id,
        النوع: e.entryType,
        التصنيف: e.category,
        المبلغ: e.amount,
        المستفيد: e.beneficiary,
        الحالة: e.status,
      })),
      'Ledger',
      `naseej-ledger-${activeYearId}.xlsx`
    );
    showToast('success', 'تم تصدير التقارير المالية بصيغة Excel');
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      const res = await apiFetch<Omit<ValidationPreview, 'importType'>>('/api/excel/validate', {
        method: 'POST',
        body: JSON.stringify({ importType, academicYearId: activeYearId, rows }),
      });
      setPreview({ ...res, importType });
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل قراءة ملف Excel');
    }
  }

  async function handleCommitImport() {
    if (!preview || preview.validRows.length === 0) return;
    setCommitting(true);
    try {
      const res = await apiFetch<{ inserted: number }>('/api/excel/commit', {
        method: 'POST',
        body: JSON.stringify({
          importType: preview.importType,
          academicYearId: activeYearId,
          rows: preview.validRows,
        }),
      });
      setPreview(null);
      showToast('success', `تم استيراد ${res.inserted} سجل بنجاح بعد التحقق`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل تنفيذ الاستيراد');
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="التقارير وتبادل بيانات Excel"
        subtitle="تصدير تقارير المدرسة بصيغة Excel وPDF، واستيراد البيانات مع التحقق والمعاينة قبل الحفظ"
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة التقرير</span>
          </button>
        }
      />

      {/* Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 space-y-3 shadow-xs">
          <div className="text-sm font-bold">بيانات الطلاب والسجلات</div>
          <p className="text-xs text-slate-500">تصدير قائمة الطلاب مع الصف والشعبة وأولياء الأمور بصيغة XLSX.</p>
          <button
            type="button"
            onClick={handleExportStudents}
            className="w-full py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel الطلاب</span>
          </button>
        </div>

        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 space-y-3 shadow-xs">
          <div className="text-sm font-bold">بيانات المدرسين والموظفين</div>
          <p className="text-xs text-slate-500">تصدير جدول الكادر الوظيفي والتخصصات والرواتب بصيغة XLSX.</p>
          <button
            type="button"
            onClick={handleExportStaff}
            className="w-full py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel الكادر</span>
          </button>
        </div>

        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-5 space-y-3 shadow-xs">
          <div className="text-sm font-bold">الأقساط والسجل المالي</div>
          <p className="text-xs text-slate-500">تصدير كشوفات الأقساط والديون وحركة الصندوق بصيغة XLSX.</p>
          <button
            type="button"
            onClick={handleExportFinance}
            className="w-full py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>تصدير التقارير المالية</span>
          </button>
        </div>
      </div>

      {/* Safe Excel Import with Validation & Preview */}
      <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-6 space-y-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold">استيراد بيانات من ملف Excel (.xlsx)</h2>
          <p className="text-xs text-slate-500 mt-1">
            يتم فحص الحقول الناقصة والتكرارات وعرض معاينة كاملة قبل تأكيد الحفظ في قاعدة البيانات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={importType}
            onChange={(e) => {
              setImportType(e.target.value as 'students' | 'staff');
              setPreview(null);
            }}
            className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            <option value="students">استيراد الطلاب (fullName, schoolCode, gradeId, sectionId)</option>
            <option value="staff">استيراد الموظفين (fullName, phone, jobTitle, baseSalary)</option>
          </select>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>اختيار ملف Excel للفحص والمعاينة</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileSelect} />
          </label>
        </div>

        {preview && (
          <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
              <span>إجمالي الصفوف: <strong>{preview.totalRows}</strong></span>
              <span className="text-emerald-700 dark:text-emerald-400">
                صالحة للاستيراد: <strong>{preview.validRows.length}</strong>
              </span>
              <span className="text-rose-700 dark:text-rose-400">
                أخطاء مرفوضة: <strong>{preview.errors.length}</strong>
              </span>
            </div>

            {preview.errors.length > 0 && (
              <div className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300 space-y-1 max-h-40 overflow-y-auto">
                {preview.errors.map((err, i) => (
                  <div key={i}>
                    صف {err.row}: {err.message}
                  </div>
                ))}
              </div>
            )}

            {preview.validRows.length > 0 && (
              <div className="space-y-3">
                <div className="max-h-60 overflow-auto border border-slate-200/70 dark:border-slate-800 rounded-[22px]">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7F7F5] dark:bg-[#111216]">
                      <tr>
                        {Object.keys(preview.validRows[0]).map((col) => (
                          <th key={col} className="text-start py-2 px-3">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {preview.validRows.slice(0, 20).map((row, idx) => (
                        <tr key={idx}>
                          {Object.values(row).map((val, cIdx) => (
                            <td key={cIdx} className="py-2 px-3">
                              {String(val)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  disabled={committing}
                  onClick={handleCommitImport}
                  className="px-5 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  {committing ? 'جاري الاستيراد...' : `تأكيد استيراد ${preview.validRows.length} سجل`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
