import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, Search, Upload, User } from 'lucide-react';
import { hasPermission } from '../../../shared/permissions';
import type { GradeLevel, Section, Stage, Student } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, uploadFileToR2 } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, ProtectedImage, SectionHeader } from '../../components/ui/Primitives';

interface StudentDetailResponse {
  student: Student;
  academicHistory: Array<{
    id: number;
    academicYearName: string;
    stageNameAr: string;
    gradeNameAr: string;
    sectionName: string;
    enrollmentStatus: string;
    finalAverage: number | null;
  }>;
  parents: Array<{ parentId: number; parentName: string; parentPhone: string; relationship: string }>;
}

export function StudentsView() {
  const { user, activeYearId, showToast } = useApp();
  const canManage = user ? hasPermission(user.role, 'students.manage') : false;

  const [students, setStudents] = useState<Student[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState('');
  const [filterGradeId, setFilterGradeId] = useState('');

  // Create Modal
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    schoolCode: '',
    gender: 'male' as 'male' | 'female',
    birthDate: '',
    phone: '',
    address: '',
    photoUrl: '',
    bloodGroup: '',
    healthStatus: 'سليم',
    allergies: 'لا يوجد',
    emergencyContactName: '',
    emergencyContactPhone: '',
    stageId: 1,
    gradeId: 1,
    sectionId: 1,
    createStudentAccount: false,
    studentPassword: '',
    parentPhone: '',
    parentName: '',
    parentPassword: '',
    relationship: 'الأب',
  });

  // Detail & Transfer Modal
  const [detail, setDetail] = useState<StudentDetailResponse | null>(null);
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [transferForm, setTransferForm] = useState({
    stageId: 1,
    gradeId: 1,
    sectionId: 1,
    status: 'active' as Student['status'],
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [stuRes, strRes] = await Promise.all([
        apiFetch<{ students: Student[] }>(
          `/api/students?academicYearId=${activeYearId}&q=${encodeURIComponent(searchQ)}&gradeId=${filterGradeId}`
        ),
        apiFetch<{ stages: Stage[]; grades: GradeLevel[]; sections: Section[] }>(
          `/api/structure?academicYearId=${activeYearId}`
        ),
      ]);
      setStudents(stuRes.students);
      setStages(strRes.stages);
      setGrades(strRes.grades);
      setSections(strRes.sections);
      if (strRes.sections.length > 0) {
        const firstSec = strRes.sections[0];
        const firstGrade = strRes.grades.find((g) => g.id === firstSec.gradeId);
        setForm((p) => ({
          ...p,
          stageId: firstGrade?.stageId ?? 1,
          gradeId: firstSec.gradeId,
          sectionId: firstSec.id,
        }));
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل بيانات الطلاب');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, searchQ, filterGradeId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFileToR2(file, { category: 'student_photo' });
      setForm((p) => ({ ...p, photoUrl: res.url }));
      showToast('success', 'تم رفع صورة الطالب إلى R2');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل رفع الصورة');
    }
  }

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/students', {
        method: 'POST',
        body: JSON.stringify({ ...form, academicYearId: activeYearId }),
      });
      setShowCreate(false);
      setForm((p) => ({
        ...p,
        fullName: '',
        schoolCode: '',
        phone: '',
        address: '',
        photoUrl: '',
        emergencyContactName: '',
        emergencyContactPhone: '',
        studentPassword: '',
        parentPhone: '',
        parentName: '',
        parentPassword: '',
      }));
      await loadData();
      showToast('success', 'تم تسجيل الطالب وإنشاء ملفه بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تسجيل الطالب');
    }
  }

  async function openDetail(id: number) {
    try {
      const res = await apiFetch<StudentDetailResponse>(`/api/students/${id}`);
      setDetail(res);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر فتح الملف');
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!transferStudent) return;
    try {
      await apiFetch(`/api/students/${transferStudent.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ ...transferForm, academicYearId: activeYearId }),
      });
      setTransferStudent(null);
      await loadData();
      showToast('success', 'تم نقل الطالب وتحديث حالته الدراسية');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر النقل');
    }
  }

  const gradeSections = sections.filter((s) => s.gradeId === form.gradeId);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="إدارة ملفات الطلاب"
        subtitle="البيانات الشخصية، الصحية والطوارئ، الرقم المدرسي، ربط ولي الأمر، والسجل الدراسي لجميع السنوات"
        action={
          canManage && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل طالب جديد</span>
            </button>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-3.5 start-4" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="بحث بالاسم أو الرقم المدرسي أو الهاتف..."
            className="w-full ps-10 pe-4 py-2.5 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-sm shadow-xs"
          />
        </div>
        <select
          value={filterGradeId}
          onChange={(e) => setFilterGradeId(e.target.value)}
          className="px-4 py-2.5 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-sm shadow-xs"
        >
          <option value="">جميع الصفوف</option>
          {grades.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nameAr}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : students.length === 0 ? (
        <EmptyState
          title="لا يوجد طلاب مسجلون في هذه التصفية"
          description="يمكنك تسجيل الطلاب يدوياً أو استيرادهم من ملف Excel."
          action={
            canManage && (
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="px-4 py-2 rounded-lg bg-teal-800 text-white text-xs font-semibold"
              >
                إضافة أول طالب
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">الرقم المدرسي</th>
                <th className="text-start py-3 px-4">اسم الطالب</th>
                <th className="text-start py-3 px-4">الصف والشعبة</th>
                <th className="text-start py-3 px-4">ولي الأمر</th>
                <th className="text-start py-3 px-4">الحالة الصحية</th>
                <th className="text-start py-3 px-4">الحالة</th>
                <th className="text-end py-3 px-4">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {students.map((st) => (
                <tr key={st.id} className="hover:bg-[#F7F7F5]/60 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">{st.schoolCode}</td>
                  <td className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => openDetail(st.id)}
                      className="inline-flex items-center gap-2 text-[#1A1C22] dark:text-slate-100 hover:underline text-start"
                    >
                      <span className="w-7 h-7 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5" />
                      </span>
                      <span>{st.fullName}</span>
                    </button>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {st.gradeNameAr} — شعبة {st.sectionName}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                    {st.parentNames || '—'} {st.parentPhones ? `· ${st.parentPhones}` : ''}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {st.healthStatus} {st.allergies && st.allergies !== 'لا يوجد' ? `(حساسية: ${st.allergies})` : ''}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {st.status === 'active'
                      ? 'مستمر'
                      : st.status === 'transferred'
                        ? 'منقول'
                        : st.status === 'graduated'
                          ? 'متخرج'
                          : 'موقوف'}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openDetail(st.id)}
                        className="text-xs text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        الملف
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setTransferStudent(st);
                            setTransferForm({
                              stageId: st.stageId,
                              gradeId: st.gradeId,
                              sectionId: st.sectionId,
                              status: st.status,
                              notes: '',
                            });
                          }}
                          className="text-xs text-teal-800 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>نقل</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Student Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="تسجيل طالب جديد" maxWidth="max-w-3xl">
        <form onSubmit={handleCreateStudent} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">اسم الطالب الكامل *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الرقم المدرسي (يُولد تلقائياً إن تُرك فارغاً)</label>
              <input
                type="text"
                dir="ltr"
                value={form.schoolCode}
                onChange={(e) => setForm({ ...form, schoolCode: e.target.value })}
                placeholder="ALM-2026-1001"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الصف الدراسي *</label>
              <select
                value={form.gradeId}
                onChange={(e) => {
                  const gId = Number(e.target.value);
                  const g = grades.find((x) => x.id === gId);
                  const firstSec = sections.find((s) => s.gradeId === gId);
                  setForm({
                    ...form,
                    gradeId: gId,
                    stageId: g?.stageId ?? 1,
                    sectionId: firstSec?.id ?? form.sectionId,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.stageNameAr} — {g.nameAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الشعبة *</label>
              <select
                value={form.sectionId}
                onChange={(e) => setForm({ ...form, sectionId: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {(gradeSections.length > 0 ? gradeSections : sections).map((s) => (
                  <option key={s.id} value={s.id}>
                    شعبة {s.name} ({s.gradeNameAr})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الجنس</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as 'male' | 'female' })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="male">ذكر</option>
                <option value="female">أنثى</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">تاريخ الميلاد</label>
              <input
                type="date"
                value={form.birthDate}
                onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الحالة الصحية</label>
              <input
                type="text"
                value={form.healthStatus}
                onChange={(e) => setForm({ ...form, healthStatus: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">الحساسية أو الأمراض المزمنة</label>
              <input
                type="text"
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">اسم جهة الطوارئ</label>
              <input
                type="text"
                value={form.emergencyContactName}
                onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">هاتف الطوارئ</label>
              <input
                type="tel"
                dir="ltr"
                value={form.emergencyContactPhone}
                onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">العنوان السكني</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold">ربط ولي الأمر (يدعم عدة أبناء على نفس الحساب)</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="tel"
                dir="ltr"
                placeholder="رقم هاتف ولي الأمر"
                value={form.parentPhone}
                onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
              <input
                type="text"
                placeholder="اسم ولي الأمر (إن كان جديداً)"
                value={form.parentName}
                onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="password"
                placeholder="كلمة مرور ولي الأمر (إن كان جديداً)"
                value={form.parentPassword}
                onChange={(e) => setForm({ ...form, parentPassword: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{form.photoUrl ? 'تم رفع الصورة ✓' : 'رفع صورة الطالب (R2)'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
            </label>

            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.createStudentAccount}
                onChange={(e) => setForm({ ...form, createStudentAccount: e.target.checked })}
              />
              <span>إنشاء حساب دخول للطالب</span>
            </label>
          </div>

          {form.createStudentAccount && (
            <div className="grid grid-cols-2 gap-3">
              <input
                type="tel"
                dir="ltr"
                required
                placeholder="رقم هاتف الطالب للدخول"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="كلمة مرور مؤقتة للطالب"
                value={form.studentPassword}
                onChange={(e) => setForm({ ...form, studentPassword: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          )}

          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ ملف الطالب
          </button>
        </form>
      </Modal>

      {/* Student Profile Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `ملف الطالب · ${detail.student.fullName}` : ''}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="flex items-start gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <ProtectedImage
                src={detail.student.photoUrl}
                alt={detail.student.fullName}
                className="w-20 h-20 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                fallback={
                  <div className="w-20 h-20 rounded-md bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                    <User className="w-7 h-7" />
                  </div>
                }
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <div>
                  <span className="text-xs text-slate-500">الرقم المدرسي:</span>{' '}
                  <strong className="font-mono tabular-nums">{detail.student.schoolCode}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500">الحالة الصحية:</span>{' '}
                  <strong>{detail.student.healthStatus}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500">الحساسية:</span>{' '}
                  <strong>{detail.student.allergies}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500">طوارئ:</span>{' '}
                  <strong>
                    {detail.student.emergencyContactName} ({detail.student.emergencyContactPhone || '—'})
                  </strong>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-slate-500 mb-2">أولياء الأمور المرتبطون</h3>
              {detail.parents.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد ولي أمر مرتبط</p>
              ) : (
                <div className="space-y-1.5">
                  {detail.parents.map((p) => (
                    <div key={p.parentId} className="text-xs">
                      {p.parentName} ({p.relationship}) · <span className="tabular-nums">{p.parentPhone}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-bold text-slate-500 mb-2">السجل الدراسي لجميع السنوات</h3>
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950">
                    <tr>
                      <th className="text-start py-2 px-3">السنة</th>
                      <th className="text-start py-2 px-3">الصف والشعبة</th>
                      <th className="text-start py-2 px-3">الحالة</th>
                      <th className="text-end py-2 px-3">المعدل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {detail.academicHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-3 tabular-nums font-medium">{h.academicYearName}</td>
                        <td className="py-2 px-3">
                          {h.gradeNameAr} - {h.sectionName}
                        </td>
                        <td className="py-2 px-3">{h.enrollmentStatus}</td>
                        <td className="py-2 px-3 text-end tabular-nums">
                          {h.finalAverage !== null ? `${h.finalAverage}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Transfer Student Modal */}
      <Modal
        open={Boolean(transferStudent)}
        onClose={() => setTransferStudent(null)}
        title={`نقل الطالب · ${transferStudent?.fullName ?? ''}`}
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">الصف الجديد</label>
            <select
              value={transferForm.gradeId}
              onChange={(e) => {
                const gId = Number(e.target.value);
                const g = grades.find((x) => x.id === gId);
                const sec = sections.find((s) => s.gradeId === gId);
                setTransferForm({
                  ...transferForm,
                  gradeId: gId,
                  stageId: g?.stageId ?? transferForm.stageId,
                  sectionId: sec?.id ?? transferForm.sectionId,
                });
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameAr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">الشعبة الجديدة</label>
            <select
              value={transferForm.sectionId}
              onChange={(e) => setTransferForm({ ...transferForm, sectionId: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {sections
                .filter((s) => s.gradeId === transferForm.gradeId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    شعبة {s.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">الحالة الدراسية</label>
            <select
              value={transferForm.status}
              onChange={(e) => setTransferForm({ ...transferForm, status: e.target.value as Student['status'] })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="active">مستمر</option>
              <option value="transferred">منقول</option>
              <option value="graduated">متخرج</option>
              <option value="suspended">موقوف</option>
            </select>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            تأكيد النقل والتحديث
          </button>
        </form>
      </Modal>
    </div>
  );
}
