import React, { useCallback, useEffect, useState } from 'react';
import { CalendarOff, Plus } from 'lucide-react';
import { hasPermission } from '../../../shared/permissions';
import type { StaffLeave, StaffProfile } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';
import { EmptyState, LoadingSkeleton, Modal, SectionHeader } from '../../components/ui/Primitives';

export function StaffView() {
  const { user, showToast } = useApp();
  const canManage = user ? hasPermission(user.role, 'staff.manage') : false;
  const canLeaves = user ? hasPermission(user.role, 'leaves.manage') : false;

  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [leaves, setLeaves] = useState<StaffLeave[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'directory' | 'leaves'>('directory');

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    phone: '',
    jobTitle: '',
    staffType: 'teacher' as StaffProfile['staffType'],
    specialty: '',
    baseSalary: 750000,
    createUserAccount: true,
    accountRole: 'teacher' as 'teacher' | 'vice_admin' | 'accountant',
    password: '',
  });

  const [showAddLeave, setShowAddLeave] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    staffId: 0,
    leaveType: 'annual' as StaffLeave['leaveType'],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    daysCount: 1,
    notes: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const sRes = await apiFetch<{ staff: StaffProfile[] }>('/api/staff');
      setStaff(sRes.staff);
      if (sRes.staff.length > 0) {
        setLeaveForm((prev) => ({ ...prev, staffId: prev.staffId || sRes.staff[0].id }));
      }
      if (canLeaves) {
        const lRes = await apiFetch<{ leaves: StaffLeave[] }>('/api/leaves');
        setLeaves(lRes.leaves);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر تحميل بيانات الكادر');
    } finally {
      setLoading(false);
    }
  }, [canLeaves, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/staff', { method: 'POST', body: JSON.stringify(staffForm) });
      setShowAddStaff(false);
      setStaffForm((p) => ({ ...p, fullName: '', phone: '', jobTitle: '', specialty: '', password: '' }));
      await loadAll();
      showToast('success', 'تمت إضافة عضو الكادر بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل الإضافة');
    }
  }

  async function handleCreateLeave(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/leaves', { method: 'POST', body: JSON.stringify(leaveForm) });
      setShowAddLeave(false);
      await loadAll();
      showToast('success', 'تم تسجيل الإجازة في السجل');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل تسجيل الإجازة');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="إدارة المدرسين والموظفين"
        subtitle="ملفات الكادر الأساسية وسجل الإجازات الإداري (بدون نظام حضور وانصراف للكادر)"
        action={
          <div className="flex items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => setShowAddStaff(true)}
                className="px-4 py-2 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مدرس / موظف</span>
              </button>
            )}
            {canLeaves && (
              <button
                type="button"
                onClick={() => setShowAddLeave(true)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <CalendarOff className="w-4 h-4" />
                <span>تسجيل إجازة</span>
              </button>
            )}
          </div>
        }
      />

      {canLeaves && (
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-full w-fit shadow-xs">
          <button
            type="button"
            onClick={() => setTab('directory')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'directory'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            دليل الكادر
          </button>
          <button
            type="button"
            onClick={() => setTab('leaves')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'leaves'
                ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                : 'text-slate-500'
            }`}
          >
            سجل الإجازات
          </button>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : tab === 'directory' ? (
        staff.length === 0 ? (
          <EmptyState title="لا يوجد مدرسون أو موظفون مسجلون حتى الآن" />
        ) : (
          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-start py-3 px-4">الاسم</th>
                  <th className="text-start py-3 px-4">رقم الهاتف</th>
                  <th className="text-start py-3 px-4">المسمى الوظيفي</th>
                  <th className="text-start py-3 px-4">التخصص</th>
                  <th className="text-end py-3 px-4">الراتب الأساسي</th>
                  <th className="text-end py-3 px-4">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {staff.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 px-4 font-semibold">{st.fullName}</td>
                    <td className="py-3 px-4 tabular-nums text-xs">{st.phone}</td>
                    <td className="py-3 px-4 text-xs">{st.jobTitle}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{st.specialty || '—'}</td>
                    <td className="py-3 px-4 text-end tabular-nums font-medium">
                      {st.baseSalary.toLocaleString()} د.ع
                    </td>
                    <td className="py-3 px-4 text-end text-xs">
                      {st.status === 'active' ? 'على رأس العمل' : st.status === 'on_leave' ? 'في إجازة' : 'غير فعال'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : leaves.length === 0 ? (
        <EmptyState title="لا توجد إجازات مسجلة" />
      ) : (
        <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-start py-3 px-4">الموظف</th>
                <th className="text-start py-3 px-4">نوع الإجازة</th>
                <th className="text-start py-3 px-4">من - إلى</th>
                <th className="text-end py-3 px-4">الأيام</th>
                <th className="text-start py-3 px-4">سُجلت بواسطة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {leaves.map((lv) => (
                <tr key={lv.id}>
                  <td className="py-3 px-4 font-semibold">{lv.staffName}</td>
                  <td className="py-3 px-4 text-xs">
                    {lv.leaveType === 'annual'
                      ? 'اعتيادية'
                      : lv.leaveType === 'sick'
                        ? 'مرضية'
                        : lv.leaveType === 'emergency'
                          ? 'اضطرارية'
                          : 'بدون راتب'}
                  </td>
                  <td className="py-3 px-4 text-xs tabular-nums">
                    {lv.startDate} → {lv.endDate}
                  </td>
                  <td className="py-3 px-4 text-end tabular-nums">{lv.daysCount}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{lv.recordedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Staff Modal */}
      <Modal open={showAddStaff} onClose={() => setShowAddStaff(false)} title="إضافة مدرس أو موظف">
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="الاسم الكامل *"
              value={staffForm.fullName}
              onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <input
              type="tel"
              required
              dir="ltr"
              placeholder="رقم الهاتف *"
              value={staffForm.phone}
              onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="text"
              required
              placeholder="المسمى الوظيفي (مثال: مدرس رياضيات) *"
              value={staffForm.jobTitle}
              onChange={(e) => setStaffForm({ ...staffForm, jobTitle: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <select
              value={staffForm.staffType}
              onChange={(e) =>
                setStaffForm({ ...staffForm, staffType: e.target.value as StaffProfile['staffType'] })
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="teacher">مدرس</option>
              <option value="admin_staff">كادر إداري</option>
              <option value="service_staff">موظف خدمات</option>
            </select>
            <input
              type="text"
              placeholder="التخصص العلمي"
              value={staffForm.specialty}
              onChange={(e) => setStaffForm({ ...staffForm, specialty: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <input
              type="number"
              placeholder="الراتب الأساسي (د.ع)"
              value={staffForm.baseSalary}
              onChange={(e) => setStaffForm({ ...staffForm, baseSalary: Number(e.target.value) })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={staffForm.createUserAccount}
              onChange={(e) => setStaffForm({ ...staffForm, createUserAccount: e.target.checked })}
            />
            <span>إنشاء حساب دخول للنظام لهذا الموظف</span>
          </label>

          {staffForm.createUserAccount && (
            <div className="grid grid-cols-2 gap-3">
              <select
                value={staffForm.accountRole}
                onChange={(e) =>
                  setStaffForm({
                    ...staffForm,
                    accountRole: e.target.value as 'teacher' | 'vice_admin' | 'accountant',
                  })
                }
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="teacher">مدرس</option>
                <option value="vice_admin">معاون إداري</option>
                <option value="accountant">محاسب</option>
              </select>
              <input
                type="password"
                required
                minLength={6}
                placeholder="كلمة مرور أولية"
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          )}

          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            حفظ ملف الموظف
          </button>
        </form>
      </Modal>

      {/* Add Leave Modal */}
      <Modal open={showAddLeave} onClose={() => setShowAddLeave(false)} title="تسجيل إجازة (الإدارة فقط)">
        <form onSubmit={handleCreateLeave} className="space-y-4">
          <select
            value={leaveForm.staffId}
            onChange={(e) => setLeaveForm({ ...leaveForm, staffId: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {staff.map((st) => (
              <option key={st.id} value={st.id}>
                {st.fullName} ({st.jobTitle})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={leaveForm.leaveType}
              onChange={(e) =>
                setLeaveForm({ ...leaveForm, leaveType: e.target.value as StaffLeave['leaveType'] })
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="annual">إجازة اعتيادية</option>
              <option value="sick">إجازة مرضية</option>
              <option value="emergency">إجازة اضطرارية</option>
              <option value="unpaid">بدون راتب</option>
            </select>
            <input
              type="number"
              min={1}
              value={leaveForm.daysCount}
              onChange={(e) => setLeaveForm({ ...leaveForm, daysCount: Number(e.target.value) })}
              placeholder="عدد الأيام"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
            <input
              type="date"
              value={leaveForm.startDate}
              onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <input
              type="date"
              value={leaveForm.endDate}
              onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="ملاحظات إدارية"
            value={leaveForm.notes}
            onChange={(e) => setLeaveForm({ ...leaveForm, notes: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-semibold">
            تسجيل الإجازة
          </button>
        </form>
      </Modal>
    </div>
  );
}
