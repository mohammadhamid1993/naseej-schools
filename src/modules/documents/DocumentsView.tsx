import React, { useCallback, useEffect, useState } from 'react';
import type { AttendanceRecord, FinancialLedgerEntry, Student } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { ProtectedImage, SchoolOfficialStampSvg, SectionHeader } from '../../components/ui/Primitives';

type DocTemplate =
  | 'tuition_receipt'
  | 'enrollment_confirmation'
  | 'grade_transcript'
  | 'student_id_card'
  | 'attendance_report'
  | 'official_letter'
  | 'graduation_transfer';

export function DocumentsView() {
  const { school, activeYearId, academicYears } = useApp();

  const [template, setTemplate] = useState<DocTemplate>('tuition_receipt');
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(0);
  const [ledger, setLedger] = useState<FinancialLedgerEntry[]>([]);
  const [selectedReceiptId, setSelectedReceiptId] = useState<number>(0);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [transcript, setTranscript] = useState<{
    subjects: Array<{ subjectNameAr: string; weightedScore: number; maxScore: number; passed: boolean }>;
    summary: { average: number; overallStatus: string };
  } | null>(null);

  const [letterTarget, setLetterTarget] = useState('إلى / مديرية التربية المحترمة');
  const [letterSubject, setLetterSubject] = useState('كتاب رسمي / تأييد');
  const [letterBody, setLetterBody] = useState(
    'تحية طيبة...\nنؤيد لكم أن الطالب المذكور أدناه هو أحد طلاب مدرستنا للعام الدراسي الحالي، وقد حرر هذا الكتاب بناءً على طلبه.'
  );
  const [serialCode] = useState(
    () => `DOC-${new Date().getFullYear()}-${String(Math.floor(100000 + Math.random() * 900000))}`
  );

  const loadBase = useCallback(async () => {
    const [sRes, lRes] = await Promise.all([
      apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${activeYearId}`),
      apiFetch<{ entries: FinancialLedgerEntry[] }>(`/api/finance/ledger?academicYearId=${activeYearId}`),
    ]);
    setStudents(sRes.students);
    const receipts = lRes.entries.filter((e) => e.receiptNumber);
    setLedger(receipts);
    if (sRes.students.length > 0 && !selectedStudentId) setSelectedStudentId(sRes.students[0].id);
    if (receipts.length > 0 && !selectedReceiptId) setSelectedReceiptId(receipts[0].id);
  }, [activeYearId, selectedReceiptId, selectedStudentId]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (!selectedStudentId) return;
    apiFetch<{
      subjects: Array<{ subjectNameAr: string; weightedScore: number; maxScore: number; passed: boolean }>;
      summary: { average: number; overallStatus: string };
    }>(`/api/student-transcript/${selectedStudentId}?academicYearId=${activeYearId}`)
      .then(setTranscript)
      .catch(() => setTranscript(null));

    apiFetch<{ records: AttendanceRecord[] }>(
      `/api/attendance?academicYearId=${activeYearId}&studentId=${selectedStudentId}`
    )
      .then((res) => setAttendance(res.records))
      .catch(() => setAttendance([]));
  }, [activeYearId, selectedStudentId]);

  const student = students.find((s) => s.id === selectedStudentId);
  const receipt = ledger.find((r) => r.id === selectedReceiptId);
  const activeYearName = academicYears.find((y) => y.id === activeYearId)?.name ?? '2025-2026';
  const issueDate = new Date().toISOString().slice(0, 10);

  const schoolNameAr = school?.schoolNameAr ?? 'مدرسة المتميزين الأهلية';
  const schoolNameEn = school?.schoolNameEn ?? 'Al Mumayizeen Private School';
  const principalName = school?.principalName ?? 'مدير المدرسة';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="no-print shrink-0 space-y-2.5">
        <SectionHeader
          title="المستندات الرسمية والطباعة (PDF)"
          subtitle="7 قوالب مدرسية رسمية قابلة للطباعة والتصدير PDF تحمل شعار المدرسة والختم والتوقيع والرقم التسلسلي"
          action={
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
            >
              طباعة / حفظ بصيغة PDF
            </button>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-3 shadow-xs">
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value as DocTemplate)}
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            <option value="tuition_receipt">1. وصل استلام الأقساط</option>
            <option value="enrollment_confirmation">2. تأييد استمرار الطالب بالدراسة</option>
            <option value="grade_transcript">3. كشف درجات الطالب</option>
            <option value="student_id_card">4. بطاقة الطالب المدرسية</option>
            <option value="attendance_report">5. تقرير الحضور والغياب</option>
            <option value="official_letter">6. كتاب إداري رسمي</option>
            <option value="graduation_transfer">7. شهادة النجاح والانتقال</option>
          </select>

          {template === 'tuition_receipt' ? (
            <select
              value={selectedReceiptId}
              onChange={(e) => setSelectedReceiptId(Number(e.target.value))}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {ledger.length === 0 && <option value={0}>لا توجد وصولات بعد</option>}
              {ledger.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.receiptNumber} — {r.beneficiary} ({r.amount.toLocaleString()} د.ع)
                </option>
              ))}
            </select>
          ) : (
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(Number(e.target.value))}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {students.length === 0 && <option value={0}>لا يوجد طلاب بعد</option>}
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.schoolCode})
                </option>
              ))}
            </select>
          )}

          {template === 'official_letter' && (
            <input
              type="text"
              value={letterTarget}
              onChange={(e) => setLetterTarget(e.target.value)}
              placeholder="الجهة الموجه إليها الكتاب"
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          )}
        </div>

        {template === 'official_letter' && (
          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-3 space-y-2.5 shadow-xs">
            <input
              type="text"
              value={letterSubject}
              onChange={(e) => setLetterSubject(e.target.value)}
              placeholder="موضوع الكتاب"
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <textarea
              rows={3}
              value={letterBody}
              onChange={(e) => setLetterBody(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
        )}
      </div>

      {/* Printable Official Document A4 Sheet */}
      <div className="flex-1 min-h-0 overflow-y-auto pe-1 print:overflow-visible print:h-auto">
        <div className="print-only-area bg-white text-slate-900 border border-slate-300 rounded-lg p-6 sm:p-10 max-w-5xl mx-auto">
        {/* Header with Logo, School Name, Serial, Issue Date */}
        <div className="flex items-center justify-between border-b-2 border-teal-900 pb-5">
          <div className="space-y-1">
            <div className="text-lg font-bold text-teal-950">{schoolNameAr}</div>
            <div className="text-xs font-semibold text-slate-600">{schoolNameEn}</div>
            <div className="text-xs text-slate-500">
              {school?.city} · {school?.phone}
            </div>
          </div>

          <img
            src={school?.logoUrl || '/assets/aistudio/______________________________0412d92a.png'}
            alt={schoolNameAr}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-lg object-cover border border-slate-200"
          />

          <div className="text-end text-xs space-y-1 tabular-nums">
            <div>
              <span className="text-slate-500">الرقم التسلسلي:</span>{' '}
              <strong className="font-mono">{receipt?.receiptNumber || serialCode}</strong>
            </div>
            <div>
              <span className="text-slate-500">تاريخ الإصدار:</span> <strong>{issueDate}</strong>
            </div>
            <div>
              <span className="text-slate-500">السنة الدراسية:</span> <strong>{activeYearName}</strong>
            </div>
          </div>
        </div>

        {/* Document Body by Template */}
        <div className="py-8 min-h-[340px]">
          {template === 'tuition_receipt' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-center underline underline-offset-8">
                وصل استلام أقساط دراسية رسمي
              </h2>
              {receipt ? (
                <div className="border border-slate-300 rounded-lg p-6 space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-slate-500">استلمنا من الطالب / ولي الأمر:</span>{' '}
                      <strong>{receipt.beneficiary}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">المبلغ المستلم:</span>{' '}
                      <strong className="tabular-nums text-base">
                        {receipt.amount.toLocaleString()} دينار عراقي
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">تاريخ القبض:</span>{' '}
                      <strong className="tabular-nums">{receipt.entryDate}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">رقم الوصل:</span>{' '}
                      <strong className="font-mono">{receipt.receiptNumber}</strong>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200">
                    <span className="text-slate-500">وذلك عن:</span> <strong>{receipt.description}</strong>
                  </div>
                </div>
              ) : (
                <p className="text-center text-slate-500">يرجى تسجيل دفعة مالية أولاً لطباعة الوصل.</p>
              )}
            </div>
          )}

          {template === 'enrollment_confirmation' && (
            <div className="space-y-6 text-sm leading-loose">
              <h2 className="text-xl font-bold text-center underline underline-offset-8">
                تأييد استمرار بالدراسة
              </h2>
              <p>
                تؤيد إدارة <strong>{schoolNameAr}</strong> أن الطالب/ة{' '}
                <strong>{student?.fullName || '................'}</strong> ذو الرقم المدرسي{' '}
                <strong className="font-mono">{student?.schoolCode || '........'}</strong> هو/هي أحد طلابنا
                المستمرين بالدوام الرسمي في الصف <strong>{student?.gradeNameAr || '........'}</strong> (شعبة{' '}
                <strong>{student?.sectionName || 'أ'}</strong>) للعام الدراسي{' '}
                <strong className="tabular-nums">{activeYearName}</strong>.
              </p>
              <p>وقد أُعطي هذا التأييد بناءً على طلب ولي الأمر لتقديمه إلى الجهات ذات العلاقة دون أي مسؤولية مالية على المدرسة.</p>
            </div>
          )}

          {template === 'grade_transcript' && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-center underline underline-offset-8">
                كشف درجات الطالب الرسمي
              </h2>
              <div className="text-sm flex justify-between bg-slate-50 p-3 rounded border border-slate-200">
                <span>
                  الاسم: <strong>{student?.fullName}</strong>
                </span>
                <span>
                  الصف: <strong>{student?.gradeNameAr} - {student?.sectionName}</strong>
                </span>
                <span>
                  المعدل: <strong className="tabular-nums">{transcript?.summary.average ?? 0}%</strong>
                </span>
              </div>
              <table className="w-full text-xs border border-slate-300">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 py-2 px-3 text-start">المادة</th>
                    <th className="border border-slate-300 py-2 px-3 text-end">الدرجة المستحقة</th>
                    <th className="border border-slate-300 py-2 px-3 text-end">العظمى</th>
                    <th className="border border-slate-300 py-2 px-3 text-end">النتيجة</th>
                  </tr>
                </thead>
                <tbody>
                  {(transcript?.subjects ?? []).map((s, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 py-2 px-3 font-medium">{s.subjectNameAr}</td>
                      <td className="border border-slate-300 py-2 px-3 text-end tabular-nums">{s.weightedScore}</td>
                      <td className="border border-slate-300 py-2 px-3 text-end tabular-nums">{s.maxScore}</td>
                      <td className="border border-slate-300 py-2 px-3 text-end">{s.passed ? 'ناجح' : 'راسب'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {template === 'student_id_card' && (
            <div className="max-w-md mx-auto border-2 border-teal-900 rounded-lg p-6 space-y-4 bg-slate-50">
              <div className="flex items-center justify-between border-b border-slate-300 pb-3">
                <div>
                  <div className="text-sm font-bold text-teal-950">{schoolNameAr}</div>
                  <div className="text-[11px] text-slate-500">بطاقة هوية طالب رسمية · {activeYearName}</div>
                </div>
                <img
                  src={school?.logoUrl || '/assets/aistudio/______________________________0412d92a.png'}
                  alt={schoolNameAr}
                  className="w-10 h-10 rounded-md object-cover"
                />
              </div>
              <div className="flex items-center gap-4">
                {student?.photoUrl && (
                  <ProtectedImage
                    src={student.photoUrl}
                    alt={student.fullName}
                    className="w-16 h-16 rounded-lg object-cover border border-slate-300 shrink-0"
                  />
                )}
                <div className="space-y-1.5 text-sm">
                  <div>
                    الاسم: <strong>{student?.fullName}</strong>
                  </div>
                  <div>
                    الرقم المدرسي: <strong className="font-mono tabular-nums">{student?.schoolCode}</strong>
                  </div>
                  <div>
                    الصف والشعبة: <strong>{student?.gradeNameAr} — {student?.sectionName}</strong>
                  </div>
                  <div>
                    هاتف الطوارئ:{' '}
                    <strong className="tabular-nums">{student?.emergencyContactPhone || student?.parentPhones || '—'}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {template === 'attendance_report' && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-center underline underline-offset-8">
                تقرير الحضور والغياب الرسمي
              </h2>
              <div className="text-sm">
                الطالب: <strong>{student?.fullName}</strong> · الصف: <strong>{student?.gradeNameAr}</strong>
              </div>
              <table className="w-full text-xs border border-slate-300">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 py-2 px-3 text-start">التاريخ</th>
                    <th className="border border-slate-300 py-2 px-3 text-start">الحالة</th>
                    <th className="border border-slate-300 py-2 px-3 text-start">الملاحظات</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="border border-slate-300 py-2 px-3 tabular-nums">{a.attendanceDate}</td>
                      <td className="border border-slate-300 py-2 px-3">
                        {a.status === 'present' ? 'حاضر' : a.status === 'absent' ? 'غائب' : 'متأخر'}
                      </td>
                      <td className="border border-slate-300 py-2 px-3">{a.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {template === 'official_letter' && (
            <div className="space-y-6 text-sm leading-loose">
              <div className="font-bold">{letterTarget}</div>
              <div className="font-bold text-center text-base">الموضوع / {letterSubject}</div>
              <p className="whitespace-pre-line">{letterBody}</p>
            </div>
          )}

          {template === 'graduation_transfer' && (
            <div className="space-y-6 text-sm leading-loose">
              <h2 className="text-xl font-bold text-center underline underline-offset-8">
                وثيقة نجاح وانتقال طالب
              </h2>
              <p>
                تشهد إدارة <strong>{schoolNameAr}</strong> بأن الطالب/ة{' '}
                <strong>{student?.fullName}</strong> (الرقم المدرسي:{' '}
                <strong className="font-mono">{student?.schoolCode}</strong>) قد أتمّ متطلبات الصف{' '}
                <strong>{student?.gradeNameAr}</strong> للعام الدراسي{' '}
                <strong className="tabular-nums">{activeYearName}</strong> بنجاح وبمعدل{' '}
                <strong className="tabular-nums">{transcript?.summary.average ?? 0}%</strong>، ولا مانع لدينا من
                انتقاله أو مواصلة دراسته في المرحلة التالية.
              </p>
            </div>
          )}
        </div>

        {/* Footer with Official Stamp, Principal Name & Signature */}
        <div className="pt-8 mt-8 border-t border-slate-300 flex items-end justify-between">
          <div className="text-xs text-slate-500">
            حرر إلكترونياً عبر نظام نسيج مدارس · {serialCode}
          </div>

          <div className="flex items-center gap-6">
            <SchoolOfficialStampSvg schoolNameAr={schoolNameAr} schoolNameEn={schoolNameEn} />
            <div className="text-center space-y-1">
              <div className="text-xs text-slate-500">توقيع مدير المدرسة</div>
              <div className="text-sm font-bold text-slate-900">{principalName}</div>
              <div className="text-xs italic text-teal-900">
                {school?.signatureText || schoolNameAr}
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
