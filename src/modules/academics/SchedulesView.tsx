import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Plus, Trash2 } from 'lucide-react';
import { DAYS_OF_WEEK } from '../../../shared/i18n';
import { hasPermission } from '../../../shared/permissions';
import type {
  ExamScheduleSlot,
  ExamType,
  GradeLevel,
  Section,
  StaffProfile,
  Subject,
  TimetableSlot,
} from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function SchedulesView() {
  const { user, activeYearId, locale, showToast } = useApp();
  const canManage = user ? hasPermission(user.role, 'schedules.manage') : false;

  const [tab, setTab] = useState<'weekly' | 'exams'>('weekly');
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [examSchedules, setExamSchedules] = useState<ExamScheduleSlot[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [teachers, setTeachers] = useState<Array<{ id: number; fullName: string }>>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const [showAddSlot, setShowAddSlot] = useState(false);
  const [slotForm, setSlotForm] = useState({
    sectionId: 0,
    subjectId: 0,
    teacherUserId: 0,
    dayOfWeek: 0,
    periodNumber: 1,
    startTime: '08:00',
    endTime: '08:45',
    roomName: '',
  });

  const [showAddExam, setShowAddExam] = useState(false);
  const [examForm, setExamForm] = useState({
    stageId: 1,
    gradeId: 1,
    sectionId: '' as string,
    subjectId: 0,
    examTypeId: 0,
    examDate: new Date().toISOString().slice(0, 10),
    startTime: '08:30',
    endTime: '10:30',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ttRes, exRes, strRes, etRes] = await Promise.all([
        apiFetch<{ slots: TimetableSlot[] }>(
          `/api/timetables?academicYearId=${activeYearId}${selectedSectionId ? `&sectionId=${selectedSectionId}` : ''}`
        ),
        apiFetch<{ schedules: ExamScheduleSlot[] }>(`/api/exam-schedules?academicYearId=${activeYearId}`),
        apiFetch<{ grades: GradeLevel[]; sections: Section[]; subjects: Subject[] }>(
          `/api/structure?academicYearId=${activeYearId}`
        ),
        apiFetch<{ examTypes: ExamType[] }>(`/api/exam-types?academicYearId=${activeYearId}`),
      ]);

      setSlots(ttRes.slots);
      setExamSchedules(exRes.schedules);
      setGrades(strRes.grades);
      setSections(strRes.sections);
      setSubjects(strRes.subjects);
      setExamTypes(etRes.examTypes);

      if (canManage) {
        const staffRes = await apiFetch<{ staff: StaffProfile[] }>('/api/staff');
        const tUsers = staffRes.staff
          .filter((s) => s.userId && s.staffType === 'teacher')
          .map((s) => ({ id: s.userId!, fullName: s.fullName }));
        setTeachers(tUsers);
        if (tUsers.length > 0 && !slotForm.teacherUserId) {
          setSlotForm((p) => ({ ...p, teacherUserId: tUsers[0].id }));
        }
      }

      if (strRes.sections.length > 0 && !slotForm.sectionId) {
        setSlotForm((p) => ({ ...p, sectionId: strRes.sections[0].id }));
      }
      if (strRes.subjects.length > 0 && !slotForm.subjectId) {
        setSlotForm((p) => ({ ...p, subjectId: strRes.subjects[0].id }));
        setExamForm((p) => ({ ...p, subjectId: strRes.subjects[0].id }));
      }
      if (etRes.examTypes.length > 0 && !examForm.examTypeId) {
        setExamForm((p) => ({ ...p, examTypeId: etRes.examTypes[0].id }));
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل الجداول');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, canManage, examForm.examTypeId, selectedSectionId, showToast, slotForm.sectionId, slotForm.subjectId, slotForm.teacherUserId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/timetables', {
        method: 'POST',
        body: JSON.stringify({ ...slotForm, academicYearId: activeYearId }),
      });
      setShowAddSlot(false);
      await loadAll();
      showToast('success', 'تمت إضافة الحصة بنجاح دون تعارض');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعارض في الجدول الدراسي');
    }
  }

  async function handleDeleteSlot(id: number) {
    try {
      await apiFetch(`/api/timetables/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل الحذف');
    }
  }

  async function handleAddExamSchedule(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/exam-schedules', {
        method: 'POST',
        body: JSON.stringify({
          ...examForm,
          academicYearId: activeYearId,
          sectionId: examForm.sectionId ? Number(examForm.sectionId) : null,
        }),
      });
      setShowAddExam(false);
      await loadAll();
      showToast('success', 'تمت إضافة موعد الامتحان');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر الإضافة');
    }
  }

  async function handlePublishExamSchedules() {
    try {
      await apiFetch('/api/exam-schedules/publish', {
        method: 'POST',
        body: JSON.stringify({ academicYearId: activeYearId }),
      });
      await loadAll();
      showToast('success', 'تم نشر جدول الامتحانات وإرسال التنبيهات للطلاب وأولياء الأمور');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل النشر');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="الجداول الدراسية وجداول الامتحانات"
        subtitle="بناء الجداول يدوياً مع منع التعارضات بين المدرسين والقاعات والحصص، ونشر مواعيد الامتحانات"
        action={
          canManage && (
            <div className="flex items-center gap-2">
              {tab === 'weekly' ? (
                <button
                  type="button"
                  onClick={() => setShowAddSlot(true)}
                  className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة حصة</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAddExam(true)}
                    className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>موعد امتحان</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePublishExamSchedules}
                    className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <BellRing className="w-4 h-4" />
                    <span>نشر وإشعار الطلاب</span>
                  </button>
                </>
              )}
            </div>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full shadow-xs">
          <button
            type="button"
            onClick={() => setTab('weekly')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'weekly'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            الجدول الأسبوعي للحصص
          </button>
          <button
            type="button"
            onClick={() => setTab('exams')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'exams'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            جدول الامتحانات
          </button>
        </div>

        {canManage && tab === 'weekly' && (
          <select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(Number(e.target.value))}
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value={0}>جميع الشعب</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.gradeNameAr} — شعبة {s.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : tab === 'weekly' ? (
        slots.length === 0 ? (
          <EmptyState title="لا توجد حصص مسجلة في الجدول بعد" />
        ) : (
          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">اليوم</th>
                  <th className="text-start py-3 px-4">الحصة</th>
                  <th className="text-start py-3 px-4">الوقت</th>
                  <th className="text-start py-3 px-4">الصف والشعبة</th>
                  <th className="text-start py-3 px-4">المادة</th>
                  <th className="text-start py-3 px-4">المدرس</th>
                  <th className="text-start py-3 px-4">القاعة</th>
                  {canManage && <th className="text-end py-3 px-4">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {slots.map((sl) => (
                  <tr key={sl.id}>
                    <td className="py-3 px-4 font-semibold">
                      {DAYS_OF_WEEK.find((d) => d.value === sl.dayOfWeek)?.[locale] ?? sl.dayOfWeek}
                    </td>
                    <td className="py-3 px-4 tabular-nums">الحصة {sl.periodNumber}</td>
                    <td className="py-3 px-4 tabular-nums">
                      {sl.startTime} - {sl.endTime}
                    </td>
                    <td className="py-3 px-4">
                      {sl.gradeNameAr} - {sl.sectionName}
                    </td>
                    <td className="py-3 px-4 font-semibold">{sl.subjectNameAr}</td>
                    <td className="py-3 px-4">{sl.teacherName}</td>
                    <td className="py-3 px-4 text-slate-500">{sl.roomName || '—'}</td>
                    {canManage && (
                      <td className="py-3 px-4 text-end">
                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(sl.id)}
                          className="text-rose-600 hover:text-rose-800"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : examSchedules.length === 0 ? (
        <EmptyState title="لا توجد مواعيد امتحانات منشورة حالياً" />
      ) : (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">التاريخ</th>
                <th className="text-start py-3 px-4">الوقت</th>
                <th className="text-start py-3 px-4">الامتحان</th>
                <th className="text-start py-3 px-4">الصف والشعبة</th>
                <th className="text-start py-3 px-4">المادة</th>
                <th className="text-end py-3 px-4">النشر</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {examSchedules.map((ex) => (
                <tr key={ex.id}>
                  <td className="py-3 px-4 tabular-nums font-semibold">{ex.examDate}</td>
                  <td className="py-3 px-4 tabular-nums">
                    {ex.startTime} - {ex.endTime}
                  </td>
                  <td className="py-3 px-4">{ex.examNameAr}</td>
                  <td className="py-3 px-4">
                    {ex.gradeNameAr} {ex.sectionName ? `- ${ex.sectionName}` : '(الجميع)'}
                  </td>
                  <td className="py-3 px-4 font-semibold">{ex.subjectNameAr}</td>
                  <td className="py-3 px-4 text-end">
                    {ex.isPublished ? 'منشور' : 'مسودة'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Timetable Slot Modal */}
      <Modal open={showAddSlot} onClose={() => setShowAddSlot(false)} title="إضافة حصة إلى الجدول">
        <form onSubmit={handleAddSlot} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={slotForm.sectionId}
              onChange={(e) => setSlotForm({ ...slotForm, sectionId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.gradeNameAr} - {s.name}
                </option>
              ))}
            </select>
            <select
              value={slotForm.subjectId}
              onChange={(e) => setSlotForm({ ...slotForm, subjectId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.nameAr}
                </option>
              ))}
            </select>
            <select
              value={slotForm.teacherUserId}
              onChange={(e) => setSlotForm({ ...slotForm, teacherUserId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {teachers.length === 0 && <option value={0}>لا يوجد مدرس بحساب دخول</option>}
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
            <select
              value={slotForm.dayOfWeek}
              onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {DAYS_OF_WEEK.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.ar}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={10}
              value={slotForm.periodNumber}
              onChange={(e) => setSlotForm({ ...slotForm, periodNumber: Number(e.target.value) })}
              placeholder="رقم الحصة"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="text"
              value={slotForm.roomName}
              onChange={(e) => setSlotForm({ ...slotForm, roomName: e.target.value })}
              placeholder="القاعة (لمنع التعارض)"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <input
              type="time"
              value={slotForm.startTime}
              onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="time"
              value={slotForm.endTime}
              onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ الحصة والتحقق من التعارض
          </button>
        </form>
      </Modal>

      {/* Add Exam Schedule Modal */}
      <Modal open={showAddExam} onClose={() => setShowAddExam(false)} title="إضافة موعد امتحان">
        <form onSubmit={handleAddExamSchedule} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={examForm.gradeId}
              onChange={(e) => {
                const gId = Number(e.target.value);
                const g = grades.find((x) => x.id === gId);
                setExamForm({ ...examForm, gradeId: gId, stageId: g?.stageId ?? 1 });
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameAr}
                </option>
              ))}
            </select>
            <select
              value={examForm.subjectId}
              onChange={(e) => setExamForm({ ...examForm, subjectId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.nameAr}
                </option>
              ))}
            </select>
            <select
              value={examForm.examTypeId}
              onChange={(e) => setExamForm({ ...examForm, examTypeId: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {examTypes.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nameAr}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={examForm.examDate}
              onChange={(e) => setExamForm({ ...examForm, examDate: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="time"
              value={examForm.startTime}
              onChange={(e) => setExamForm({ ...examForm, startTime: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="time"
              value={examForm.endTime}
              onChange={(e) => setExamForm({ ...examForm, endTime: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ موعد الامتحان
          </button>
        </form>
      </Modal>
    </div>
  );
}
