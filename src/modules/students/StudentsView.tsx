import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { hasPermission } from '../../../shared/permissions';
import type { GradeLevel, Section, Stage, Student } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, uploadFileToR2 } from '../../lib/api';
import { Badge, EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function StudentsView() {
  const { user, activeYearId, openStudentOverview, showToast } = useApp();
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

  // Transfer Modal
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
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="إدارة ملفات الطلاب"
        subtitle="البيانات الشخصية، الصحية والطوارئ، الرقم المدرسي، ربط ولي الأمر، والسجل الدراسي لجميع السنوات"
        action={
          canManage && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
            >
              تسجيل طالب جديد
            </button>
          )
        }
      />

      {/* Filter Bar */}
      <div className="shrink-0 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute top-3.5 start-4" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="بحث بالاسم أو الرقم المدرسي أو الهاتف..."
            className="w-full ps-10 pe-4 py-2 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-sm shadow-xs"
          />
        </div>
        <select
          value={filterGradeId}
          onChange={(e) => setFilterGradeId(e.target.value)}
          className="px-4 py-2 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-sm shadow-xs"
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
        <div className="flex-1 min-h-0">
          <LoadingSkeleton rows={5} />
        </div>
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
        <>
          <div className="hidden md:block flex-1 min-h-[240px] lg:min-h-0 overflow-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] shadow-xs">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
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
                        onClick={() => openStudentOverview(st.id)}
                        className="text-[#1A1C22] dark:text-slate-100 hover:underline text-start"
                      >
                        {st.fullName}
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
                          onClick={() => openStudentOverview(st.id)}
                          className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline"
                        >
                          ملف 360°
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
                            className="text-xs text-teal-800 dark:text-teal-400 hover:underline"
                          >
                            نقل
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden flex-1 min-h-0 overflow-y-auto space-y-2.5">
            {students.map((st) => (
              <div
                key={st.id}
                className="p-3.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 text-xs space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openStudentOverview(st.id)}
                    className="text-sm font-bold text-start truncate hover:underline"
                  >
                    {st.fullName}
                  </button>
                  <Badge tone={st.status === 'active' ? 'green' : 'amber'}>
                    {st.status === 'active'
                      ? 'مستمر'
                      : st.status === 'transferred'
                        ? 'منقول'
                        : st.status === 'graduated'
                          ? 'متخرج'
                          : 'موقوف'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {st.gradeNameAr} — شعبة {st.sectionName}
                  </span>
                  <span className="font-mono tabular-nums">{st.schoolCode}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {st.parentNames ? `ولي الأمر: ${st.parentNames}` : 'لا يوجد ولي أمر مرتبط'}{' '}
                  {st.parentPhones ? `· ${st.parentPhones}` : ''}
                </div>
                <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openStudentOverview(st.id)}
                    className="min-h-[36px] px-3.5 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold"
                  >
                    ملف 360°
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
                      className="min-h-[36px] px-3.5 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      نقل / تعديل
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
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
            <label className="inline-flex items-center px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">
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
