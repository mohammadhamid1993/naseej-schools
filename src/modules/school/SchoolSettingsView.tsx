import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError, uploadFileToR2 } from '../../lib/api';
import { SectionHeader } from '../../components/ui/Primitives';

export function SchoolSettingsView() {
  const { school, refreshSession, showToast } = useApp();
  const [form, setForm] = useState({
    schoolNameAr: '',
    schoolNameEn: '',
    principalName: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    logoUrl: '',
    stampUrl: '',
    signatureText: '',
    passingScoreDefault: 50,
    maxScoreDefault: 100,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (school) {
      setForm({
        schoolNameAr: school.schoolNameAr,
        schoolNameEn: school.schoolNameEn,
        principalName: school.principalName,
        phone: school.phone,
        email: school.email,
        address: school.address,
        city: school.city,
        logoUrl: school.logoUrl,
        stampUrl: school.stampUrl,
        signatureText: school.signatureText,
        passingScoreDefault: school.passingScoreDefault,
        maxScoreDefault: school.maxScoreDefault,
      });
    }
  }, [school]);

  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFileToR2(file, { category: 'school_branding' });
      setForm((prev) => ({ ...prev, logoUrl: uploaded.url }));
      showToast('success', 'تم رفع شعار المدرسة إلى R2');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'فشل رفع الشعار');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/school', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      await refreshSession();
      showToast('success', 'تم حفظ إعدادات المدرسة بنجاح');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'تعذر حفظ الإعدادات');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="إعدادات وهوية المدرسة"
        subtitle="بيانات المدرسة المستقلة المستخدمة في الواجهات والمستندات والكتب الرسمية"
      />

      <form
        onSubmit={handleSave}
        className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 w-full flex flex-col justify-between gap-4 shadow-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1">اسم المدرسة (عربي)</label>
            <input
              type="text"
              required
              value={form.schoolNameAr}
              onChange={(e) => setForm({ ...form, schoolNameAr: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">اسم المدرسة (إنجليزي)</label>
            <input
              type="text"
              required
              value={form.schoolNameEn}
              onChange={(e) => setForm({ ...form, schoolNameEn: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">اسم مدير المدرسة (للتوقيع الرسمي)</label>
            <input
              type="text"
              value={form.principalName}
              onChange={(e) => setForm({ ...form, principalName: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">نص التوقيع الرسمي</label>
            <input
              type="text"
              value={form.signatureText}
              onChange={(e) => setForm({ ...form, signatureText: e.target.value })}
              placeholder="مدير مدرسة المتميزين الأهلية"
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">رقم هاتف المدرسة</label>
            <input
              type="tel"
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">البريد الإلكتروني</label>
            <input
              type="email"
              dir="ltr"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">المدينة / المحافظة</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">العنوان الكامل</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">درجة النجاح الافتراضية</label>
            <input
              type="number"
              value={form.passingScoreDefault}
              onChange={(e) => setForm({ ...form, passingScoreDefault: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">الدرجة العظمى الافتراضية</label>
            <input
              type="number"
              value={form.maxScoreDefault}
              onChange={(e) => setForm({ ...form, maxScoreDefault: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="shrink-0 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-4">
          <label className="inline-flex items-center px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <span>تحديث شعار المدرسة (R2)</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleUploadLogo} />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold disabled:opacity-60"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
          </button>
        </div>
      </form>
    </div>
  );
}
