import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Lock,
  Moon,
  Phone,
  RotateCcw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { AuthUser, SchoolConfig } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';

const HERO_IMG = '/src/assets/images/school_campus_hero_1797030464889.jpg';
const CREST_IMG = '/src/assets/images/school_crest_logo_1797030465136.jpg';

function PastelArcsBackdrop() {
  return (
    <svg
      viewBox="0 0 400 260"
      className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none opacity-90 dark:opacity-25"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <circle cx="200" cy="235" r="185" fill="none" stroke="#BEE4C9" strokeWidth="26" strokeOpacity="0.85" />
      <circle cx="200" cy="235" r="142" fill="none" stroke="#F4C7A1" strokeWidth="22" strokeOpacity="0.82" />
      <circle cx="200" cy="235" r="102" fill="none" stroke="#C6E4F7" strokeWidth="18" strokeOpacity="0.82" />
      <circle cx="200" cy="235" r="68" fill="none" stroke="#FBD5EC" strokeWidth="14" strokeOpacity="0.85" />
    </svg>
  );
}

export function AuthView() {
  const { user, locale, theme, toggleLocale, toggleTheme, loginSuccess, refreshSession, logout, showToast } =
    useApp();

  const [checking, setChecking] = useState(true);
  const [bootstrapError, setBootstrapError] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState<SchoolConfig | null>(null);

  // Login state
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // First-run principal bootstrap state
  const [adminName, setAdminName] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Forgot password modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetTab, setResetTab] = useState<'request' | 'verify'>('request');
  const [resetPhone, setResetPhone] = useState('');
  const [resetNotes, setResetNotes] = useState('');
  const [resetSubmittedMsg, setResetSubmittedMsg] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [resetErrorMsg, setResetErrorMsg] = useState('');

  // Forced password change state (after OTP login)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const loadBootstrapStatus = () => {
    setChecking(true);
    setBootstrapError('');
    setErrorMsg('');
    apiFetch<{ needsSetup: boolean; school: SchoolConfig | null }>('/api/auth/bootstrap-status')
      .then((res) => {
        setNeedsSetup(Boolean(res?.needsSetup));
        setSchoolInfo(res?.school ?? null);
      })
      .catch((err) => {
        setBootstrapError(
          err instanceof ApiError
            ? err.message
            : 'تعذر الاتصال بخادم المدرسة (/api/auth/bootstrap-status)'
        );
      })
      .finally(() => setChecking(false));
  };

  useEffect(() => {
    loadBootstrapStatus();
  }, []);

  async function handleBootstrapAdmin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({ fullName: adminName, phone: adminPhone, password: adminPassword }),
      });
      await loginSuccess(res.token, res.user);
      showToast('success', locale === 'ar' ? 'تم تأسيس حساب مدير المدرسة بنجاح' : 'Principal account initialized');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'تعذر إنشاء الحساب');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      });
      await loginSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'فشل تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  }

  async function handleForcedPasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (newPassword.length < 6) {
      setErrorMsg('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      await refreshSession();
      showToast('success', 'تم تحديث كلمة المرور بنجاح');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'فشل تغيير كلمة المرور');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setResetErrorMsg('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/request-password-reset', {
        method: 'POST',
        body: JSON.stringify({ phone: resetPhone, notes: resetNotes }),
      });
      setResetSubmittedMsg(res.message);
      setResetPhone('');
      setResetNotes('');
    } catch (err) {
      setResetErrorMsg(err instanceof ApiError ? err.message : 'تعذر إرسال الطلب');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyResetCode(e: React.FormEvent) {
    e.preventDefault();
    setResetErrorMsg('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/verify-reset-code', {
        method: 'POST',
        body: JSON.stringify({ phone: resetPhone, code: verifyCode }),
      });
      setShowResetModal(false);
      setVerifyCode('');
      await loginSuccess(res.token, res.user);
    } catch (err) {
      setResetErrorMsg(err instanceof ApiError ? err.message : 'رمز الاستعادة غير صحيح أو منتهي الصلاحية');
    } finally {
      setLoading(false);
    }
  }

  const schoolTitle =
    locale === 'ar'
      ? schoolInfo?.schoolNameAr || 'مدرسة المتميزين الأهلية'
      : schoolInfo?.schoolNameEn || 'Al Mumayizeen Private School';

  const DirectionalChevron = locale === 'ar' ? ChevronLeft : ChevronRight;

  // Forced Password Change Screen (after logging in with one-time WhatsApp reset PIN)
  if (user && user.mustChangePassword === 1) {
    return (
      <div className="min-h-screen flex items-end sm:items-center justify-center p-0 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/[0.08] rounded-t-[34px] sm:rounded-[32px] p-6 sm:p-8 shadow-xl pb-safe">
          <div className="flex items-center gap-3.5 mb-6">
            <div className="w-11 h-11 rounded-full bg-[#E7F3E2] dark:bg-emerald-950/60 text-[#2F6D36] dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#161618] dark:text-white">
                تعيين كلمة مرور جديدة إلزامي
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                تم الدخول بالرمز المؤقت — يرجى تعيين كلمة مرور دائمة خاصة بك
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#FBE8F3] dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleForcedPasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-12 px-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-12 px-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-12 px-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-semibold transition-transform active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'جاري الحفظ...' : 'حفظ والدخول للنظام'}
              </button>
              <button
                type="button"
                onClick={logout}
                className="h-12 px-5 rounded-full border border-black/10 dark:border-white/10 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                خروج
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-12 lg:p-6 lg:gap-6 max-w-[1440px] mx-auto">
      {/* Top Phone Onboarding Hero / Desktop Visual Showcase Column */}
      <div className="lg:col-span-6 relative bg-[#F3EFE9] dark:bg-[#181A20] lg:rounded-[34px] overflow-hidden flex flex-col justify-between min-h-[260px] sm:min-h-[300px] lg:min-h-full pb-12 lg:pb-8">
        <PastelArcsBackdrop />

        {/* Subtle Top Utility Controls (Matches Screen 1 Clean Floating Icons) */}
        <div className="relative z-10 flex items-center justify-between p-4 sm:p-6">
          <div className="flex items-center gap-2.5 bg-white/85 dark:bg-[#1E2028]/85 backdrop-blur-md ps-2 pe-3.5 py-1.5 rounded-full border border-black/[0.05] dark:border-white/10">
            <img
              src={schoolInfo?.logoUrl || CREST_IMG}
              alt={schoolTitle}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-black/10"
            />
            <span className="text-xs font-bold text-[#161618] dark:text-white truncate max-w-[170px]">
              {schoolTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              className="h-10 px-3.5 rounded-full bg-white/90 dark:bg-[#1E2028]/90 backdrop-blur-md border border-black/[0.06] dark:border-white/10 text-xs font-semibold text-[#161618] dark:text-white flex items-center gap-1.5 hover:bg-white transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{locale === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#1E2028]/90 backdrop-blur-md border border-black/[0.06] dark:border-white/10 text-[#161618] dark:text-white flex items-center justify-center hover:bg-white transition-colors"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Center / Bottom Campus Visual Portrait */}
        <div className="relative z-10 px-6 flex flex-col items-center justify-center my-auto text-center">
          <div className="w-28 h-28 sm:w-32 sm:h-32 lg:w-52 lg:h-52 rounded-[28px] lg:rounded-[36px] overflow-hidden border-4 border-white dark:border-[#242730] shadow-lg bg-white">
            <img
              src={HERO_IMG}
              alt={schoolTitle}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="hidden lg:block mt-6 max-w-md">
            <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              {locale === 'ar' ? 'نسيج مدارس · نظام المدارس الأهلية العراقية' : 'NASEEJ Schools · Private School Platform'}
            </div>
            <h2 className="mt-2 text-3xl font-bold text-[#161618] dark:text-white leading-snug text-balance">
              {schoolTitle}
            </h2>
            <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {locale === 'ar'
                ? 'منظومة إدارية ومالية وأكاديمية متكاملة مصممة للهاتف أولاً وتتكيف تلقائياً مع كل الشاشات.'
                : 'Integrated mobile-first academic, financial, and administrative system tailored for Iraqi private schools.'}
            </p>
          </div>
        </div>
      </div>

      {/* Curved White Sheet Card (Phone Bottom Sheet -> Desktop Right Panel) */}
      <div className="lg:col-span-6 relative z-20 -mt-8 lg:mt-0 flex-1 flex flex-col justify-between bg-white dark:bg-[#1A1C22] rounded-t-[34px] lg:rounded-[34px] border border-black/[0.05] dark:border-white/[0.07] shadow-[0_-10px_35px_rgba(0,0,0,0.05)] lg:shadow-xs p-6 sm:p-10 pb-safe">
        <div className="my-auto max-w-md w-full mx-auto">
          {checking ? (
            <div className="space-y-4">
              <div className="h-8 w-52 mx-auto bg-zinc-100 dark:bg-zinc-800 rounded-full animate-pulse" />
              <div className="h-4 w-64 mx-auto bg-zinc-100 dark:bg-zinc-800 rounded-full animate-pulse" />
              <div className="h-12 w-full bg-zinc-100 dark:bg-zinc-800 rounded-2xl animate-pulse mt-6" />
              <div className="h-12 w-full bg-zinc-100 dark:bg-zinc-800 rounded-2xl animate-pulse" />
              <div className="h-14 w-full bg-zinc-200 dark:bg-zinc-700 rounded-full animate-pulse" />
            </div>
          ) : bootstrapError ? (
            <div className="space-y-5 text-center">
              <h1 className="text-2xl font-bold text-[#161618] dark:text-white text-balance">
                تعذر التحقق من جاهزية النظام
              </h1>
              <div className="p-4 rounded-2xl bg-[#FBE8F3] dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 leading-relaxed text-start">
                {bootstrapError}
              </div>
              <button
                type="button"
                onClick={loadBootstrapStatus}
                className="w-full h-[54px] p-1.5 pe-5 ps-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-semibold flex items-center justify-between transition-transform active:scale-[0.99]"
              >
                <span className="w-10 h-10 rounded-full bg-white text-[#161618] dark:bg-[#161618] dark:text-white flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </span>
                <span>إعادة المحاولة</span>
                <span className="flex items-center opacity-70">
                  <DirectionalChevron className="w-4 h-4" />
                </span>
              </button>
            </div>
          ) : needsSetup ? (
            <div>
              <div className="text-center mb-6">
                <h1 className="text-2xl sm:text-3xl font-bold text-[#161618] dark:text-white leading-tight text-balance">
                  تأسيس حساب مدير المدرسة الأول
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  النظام جاهز للتشغيل لأول مرة لنسخة <strong className="text-[#161618] dark:text-white">{schoolTitle}</strong>.
                </p>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-2xl bg-[#FBE8F3] dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleBootstrapAdmin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    اسم مدير المدرسة الكامل
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-400 absolute top-4 start-4" />
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="مثال: محمد حامد"
                      className="w-full h-12 ps-11 pe-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    رقم الهاتف (لتسجيل الدخول)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-zinc-400 absolute top-4 start-4" />
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="07700000000"
                      className="w-full h-12 ps-11 pe-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm tabular-nums focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    كلمة المرور (6 أحرف على الأقل)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute top-4 start-4" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full h-12 ps-11 pe-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-[54px] p-1.5 pe-5 ps-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-semibold flex items-center justify-between transition-transform active:scale-[0.99] disabled:opacity-60"
                  >
                    <span className="w-10 h-10 rounded-full bg-white text-[#161618] dark:bg-[#161618] dark:text-white flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4" />
                    </span>
                    <span>{loading ? 'جاري التأسيس...' : 'إنشاء حساب المدير والبدء'}</span>
                    <span className="flex items-center opacity-70" aria-hidden="true">
                      <DirectionalChevron className="w-4 h-4 -mx-1" />
                      <DirectionalChevron className="w-4 h-4 -mx-1 opacity-60" />
                    </span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div>
              <div className="text-center mb-6">
                <h1 className="text-2xl sm:text-3xl font-bold text-[#161618] dark:text-white leading-tight text-balance">
                  {locale === 'ar' ? 'تسجيل الدخول إلى النظام المدرسي' : 'Ready to Start Your School Day'}
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {locale === 'ar'
                    ? 'أدخل رقم الهاتف وكلمة المرور المخصصة لحسابك من قبل إدارة المدرسة'
                    : 'Enter your registered phone number and password to continue'}
                </p>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-2xl bg-[#FBE8F3] dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    {locale === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-zinc-400 absolute top-4 start-4" />
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="07701234567"
                      className="w-full h-12 ps-11 pe-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    {locale === 'ar' ? 'كلمة المرور أو الرمز المؤقت' : 'Password or One-Time PIN'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute top-4 start-4" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full h-12 ps-11 pe-4 rounded-2xl border border-transparent focus:border-[#161618] dark:focus:border-white bg-[#F4F4F6] dark:bg-[#111216] text-sm focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-[54px] p-1.5 pe-5 ps-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-semibold flex items-center justify-between transition-transform active:scale-[0.99] disabled:opacity-60"
                  >
                    <span className="w-10 h-10 rounded-full bg-white text-[#161618] dark:bg-[#161618] dark:text-white flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4" />
                    </span>
                    <span>
                      {loading
                        ? locale === 'ar'
                          ? 'جاري التحقق...'
                          : 'Signing in...'
                        : locale === 'ar'
                          ? 'متابعة وتسجيل الدخول'
                          : 'Continue'}
                    </span>
                    <span className="flex items-center opacity-70" aria-hidden="true">
                      <DirectionalChevron className="w-4 h-4 -mx-1" />
                      <DirectionalChevron className="w-4 h-4 -mx-1 opacity-60" />
                    </span>
                  </button>
                </div>
              </form>

              <div className="mt-5 pt-4 border-t border-black/[0.06] dark:border-white/[0.08] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(true);
                    setResetTab('request');
                    setResetSubmittedMsg('');
                    setResetErrorMsg('');
                    setErrorMsg('');
                  }}
                  className="text-xs font-semibold text-[#161618] dark:text-zinc-200 hover:underline py-2 px-3"
                >
                  {locale === 'ar'
                    ? 'نسيت كلمة المرور؟ استعادة الحساب عبر الإدارة'
                    : 'Forgot password? Recover via Admin'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
          {schoolTitle} · {locale === 'ar' ? 'منظومة إدارة مدرسية مستقلة' : 'Dedicated School Instance'}
        </div>
      </div>

      {/* Password Reset Request & Code Verification Modal (Mobile Bottom Sheet -> Desktop Modal) */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/[0.08] rounded-t-[30px] sm:rounded-[28px] p-6 space-y-4 pb-safe shadow-2xl">
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <span className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#161618] dark:text-white">استعادة كلمة المرور</h3>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                اطلب رمزاً مؤقتاً من مدير المدرسة عبر واتساب، أو أدخل الرمز الذي استلمته لتعيين كلمة مرور جديدة.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F4F6] dark:bg-[#111216] rounded-full text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetTab('request');
                  setResetErrorMsg('');
                  setResetSubmittedMsg('');
                }}
                className={`py-2.5 rounded-full font-semibold transition-colors ${
                  resetTab === 'request'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                    : 'text-zinc-500'
                }`}
              >
                طلب رمز من الإدارة
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetTab('verify');
                  setResetErrorMsg('');
                  setResetSubmittedMsg('');
                }}
                className={`py-2.5 rounded-full font-semibold transition-colors ${
                  resetTab === 'verify'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                    : 'text-zinc-500'
                }`}
              >
                لدي رمز استعادة مؤقت
              </button>
            </div>

            {resetErrorMsg && (
              <div className="p-3 rounded-2xl bg-[#FBE8F3] dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                {resetErrorMsg}
              </div>
            )}

            {resetTab === 'verify' ? (
              <form onSubmit={handleVerifyResetCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    رقم الهاتف المسجل
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="07701234567"
                    className="w-full h-12 px-4 rounded-2xl border border-transparent focus:border-[#161618] bg-[#F4F4F6] dark:bg-[#111216] text-sm tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    رمز الاستعادة المؤقت (لمرة واحدة)
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="123456"
                    className="w-full h-12 px-4 rounded-2xl border border-transparent focus:border-[#161618] bg-[#F4F4F6] dark:bg-[#111216] text-sm font-mono tracking-widest tabular-nums focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 h-12 px-4 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-sm font-semibold"
                  >
                    {loading ? 'جاري التحقق...' : 'التحقق وتعيين كلمة مرور جديدة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="h-12 px-5 rounded-full border border-black/10 dark:border-white/10 text-sm"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            ) : resetSubmittedMsg ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#E7F3E2] dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  {resetSubmittedMsg}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetSubmittedMsg('');
                      setResetTab('verify');
                    }}
                    className="flex-1 h-12 px-4 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-semibold"
                  >
                    أدخلت الرمز المستلم؟ تحقق الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="h-12 px-5 rounded-full border border-black/10 dark:border-white/10 text-xs"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    رقم الهاتف المسجل
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="07701234567"
                    className="w-full h-12 px-4 rounded-2xl border border-transparent focus:border-[#161618] bg-[#F4F4F6] dark:bg-[#111216] text-sm tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    ملاحظة للإدارة (اختياري - مثل الاسم أو صف الطالب)
                  </label>
                  <input
                    type="text"
                    value={resetNotes}
                    onChange={(e) => setResetNotes(e.target.value)}
                    className="w-full h-12 px-4 rounded-2xl border border-transparent focus:border-[#161618] bg-[#F4F4F6] dark:bg-[#111216] text-sm focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 h-12 px-4 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-sm font-semibold"
                  >
                    {loading ? 'جاري الإرسال...' : 'إرسال الطلب للإدارة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="h-12 px-5 rounded-full border border-black/10 dark:border-white/10 text-sm"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
