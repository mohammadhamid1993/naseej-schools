import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { AuthUser, SchoolConfig } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';

const HERO_IMG = '/src/assets/images/school_campus_hero_1797030464889.jpg';
const CREST_IMG = '/assets/aistudio/______________________________0412d92a.png';

const INPUT_CLASS =
  'w-full h-12 px-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-[#F7F7F5] dark:bg-[#111216] text-sm text-[#1A1C22] dark:text-slate-100 focus:outline-none focus:border-[#161618] dark:focus:border-white focus:bg-white dark:focus:bg-[#1A1C22] transition-colors';

function PastelArcsBackdrop() {
  return (
    <svg
      viewBox="0 0 360 220"
      className="w-full h-full object-cover opacity-90 pointer-events-none select-none"
      aria-hidden="true"
    >
      <circle cx="180" cy="180" r="165" fill="none" stroke="#D5EDE0" strokeWidth="18" />
      <circle cx="180" cy="180" r="130" fill="none" stroke="#FBD5BE" strokeWidth="18" />
      <circle cx="180" cy="180" r="95" fill="none" stroke="#DCEBFB" strokeWidth="18" />
      <circle cx="180" cy="180" r="60" fill="none" stroke="#FCE0EA" strokeWidth="16" />
    </svg>
  );
}

export function AuthView() {
  const { user, locale, theme, pwa, toggleLocale, toggleTheme, loginSuccess, refreshSession, logout, showToast } =
    useApp();

  const [checking, setChecking] = useState(true);
  const [bootstrapError, setBootstrapError] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState<SchoolConfig | null>(null);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [adminName, setAdminName] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetTab, setResetTab] = useState<'request' | 'verify'>('request');
  const [resetPhone, setResetPhone] = useState('');
  const [resetNotes, setResetNotes] = useState('');
  const [resetSubmittedMsg, setResetSubmittedMsg] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [resetErrorMsg, setResetErrorMsg] = useState('');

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

  // Forced Password Change Screen
  if (user && user.mustChangePassword === 1) {
    return (
      <div className="h-[100dvh] w-full overflow-y-auto flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[34px] p-6 sm:p-7 shadow-xl">
          <div className="pb-4 mb-5 border-b border-slate-200/70 dark:border-slate-800">
            <h1 className="text-lg font-bold text-[#1A1C22] dark:text-slate-100">
              تعيين كلمة مرور جديدة إلزامي
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              تم الدخول بالرمز المؤقت — يرجى تعيين كلمة مرور دائمة خاصة بك
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleForcedPasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-12 px-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold transition-opacity disabled:opacity-60"
              >
                {loading ? 'جاري الحفظ...' : 'حفظ والدخول للنظام'}
              </button>
              <button
                type="button"
                onClick={logout}
                className="h-12 px-5 rounded-full border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300"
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
    <div className="h-[100dvh] w-full overflow-y-auto lg:overflow-hidden flex flex-col">
      {/* Top Pill Bar */}
      <header className="w-full px-4 sm:px-8 pt-3 pb-1.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={schoolInfo?.logoUrl || CREST_IMG}
            alt={schoolTitle}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-slate-200/80 dark:border-slate-700 shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-[#1A1C22] dark:text-slate-100 truncate">
              {schoolTitle}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {locale === 'ar' ? 'نسيج مدارس' : 'NASEEJ Schools'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pwa.canInstall && (
            <button
              type="button"
              onClick={() => void pwa.promptInstall()}
              className="h-9 px-3.5 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold shadow-xs"
            >
              <span>{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleLocale}
            className="h-9 px-3.5 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white/90 dark:bg-[#1A1C22] text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs"
          >
            <span>{locale === 'ar' ? 'EN' : 'AR'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white/90 dark:bg-[#1A1C22] text-slate-600 dark:text-slate-300 flex items-center justify-center shadow-xs"
            aria-label="Toggle Theme"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Mobile-First Pastel Hero + White Sheet */}
      <div className="flex-1 min-h-0 w-full px-4 sm:px-8 lg:px-12 py-2 sm:py-3 flex flex-col justify-center lg:grid lg:grid-cols-12 lg:items-center gap-4 lg:gap-8">
        {/* Visual Pastel Arcs Hero (inspired by Screen 1) */}
        <div className="lg:col-span-6 flex flex-col items-center text-center">
          <div className="relative w-full max-w-sm h-28 sm:h-40 lg:h-52 flex items-end justify-center overflow-hidden">
            <div className="absolute inset-0 flex items-end justify-center">
              <PastelArcsBackdrop />
            </div>
            <img
              src={HERO_IMG}
              alt={schoolTitle}
              referrerPolicy="no-referrer"
              className="relative z-10 w-24 h-24 sm:w-32 sm:h-32 lg:w-40 lg:h-40 rounded-full object-cover border-4 border-white dark:border-[#1A1C22] shadow-lg mb-1"
            />
          </div>

          <h2 className="mt-2 text-lg sm:text-2xl lg:text-3xl font-bold text-[#1A1C22] dark:text-white tracking-tight text-balance">
            {locale === 'ar' ? 'منظومة الإدارة المدرسية' : 'School Management System'}
          </h2>
          <p className="mt-1 max-w-md text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {locale === 'ar'
              ? 'بوابة الطلاب، الكادر التدريسي، الحضور، الدرجات، والأقساط الدراسية.'
              : 'Portal for students, faculty, attendance, grades, and tuition records.'}
          </p>
        </div>

        {/* White Elevated Sheet Card */}
        <div className="lg:col-span-6 w-full max-w-lg mx-auto">
          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[30px] p-5 sm:p-6 shadow-xl">
            {checking ? (
              <div className="space-y-4">
                <div className="h-6 w-48 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
                <div className="h-4 w-64 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
                <div className="h-12 w-full bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse mt-4" />
                <div className="h-12 w-full bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
                <div className="h-12 w-full bg-slate-200 dark:bg-slate-700 rounded-full animate-pulse" />
              </div>
            ) : bootstrapError ? (
              <div className="space-y-4">
                <h1 className="text-lg font-bold text-[#1A1C22] dark:text-slate-100">
                  تعذر التحقق من جاهزية النظام
                </h1>
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                  {bootstrapError}
                </div>
                <button
                  type="button"
                  onClick={loadBootstrapStatus}
                  className="w-full h-12 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold flex items-center justify-center transition-opacity"
                >
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            ) : needsSetup ? (
              <div>
                <div className="mb-5">
                  <h1 className="text-xl font-bold text-[#1A1C22] dark:text-slate-100">
                    تأسيس حساب مدير المدرسة الأول
                  </h1>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    إعداد الحساب الإداري الرئيسي لـ <strong className="text-[#1A1C22] dark:text-slate-100">{schoolTitle}</strong>.
                  </p>
                </div>

                {errorMsg && (
                  <div className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleBootstrapAdmin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      اسم مدير المدرسة الكامل
                    </label>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="مثال: محمد حامد"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم الهاتف (لتسجيل الدخول)
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="07700000000"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      كلمة المرور (6 أحرف على الأقل)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-12 px-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold flex items-center justify-center transition-opacity disabled:opacity-60"
                    >
                      <span>{loading ? 'جاري التأسيس...' : 'إنشاء حساب المدير والبدء'}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div>
                <div className="mb-5">
                  <h1 className="text-xl font-bold text-[#1A1C22] dark:text-slate-100">
                    {locale === 'ar' ? 'تسجيل الدخول إلى النظام المدرسي' : 'Sign in to School System'}
                  </h1>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {locale === 'ar'
                      ? 'أدخل رقم الهاتف وكلمة المرور المخصصة لحسابك من قبل إدارة المدرسة'
                      : 'Enter your registered phone number and password issued by school administration'}
                  </p>
                </div>

                {errorMsg && (
                  <div className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {locale === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="07701234567"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {locale === 'ar' ? 'كلمة المرور أو الرمز المؤقت' : 'Password or One-Time PIN'}
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-12 px-5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold flex items-center justify-center transition-opacity disabled:opacity-60 shadow-md"
                    >
                      <span>
                        {loading
                          ? locale === 'ar'
                            ? 'جاري التحقق...'
                            : 'Signing in...'
                          : locale === 'ar'
                            ? 'تسجيل الدخول'
                            : 'Continue'}
                      </span>
                    </button>
                  </div>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetModal(true);
                      setResetTab('request');
                      setResetSubmittedMsg('');
                      setResetErrorMsg('');
                      setErrorMsg('');
                    }}
                    className="text-xs font-semibold text-teal-800 dark:text-teal-400 hover:underline py-1.5 px-2"
                  >
                    {locale === 'ar'
                      ? 'نسيت كلمة المرور؟ استعادة الحساب عبر الإدارة'
                      : 'Forgot password? Recover via Admin'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Password Reset Request & Code Verification Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 space-y-4 pb-safe shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-[#1A1C22] dark:text-slate-100">استعادة كلمة المرور</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                اطلب رمزاً مؤقتاً من مدير المدرسة عبر واتساب، أو أدخل الرمز الذي استلمته لتعيين كلمة مرور جديدة.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F7F5] dark:bg-[#111216] rounded-full border border-slate-200/70 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetTab('request');
                  setResetErrorMsg('');
                  setResetSubmittedMsg('');
                }}
                className={`py-2 rounded-full font-bold transition-colors ${
                  resetTab === 'request'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                    : 'text-slate-600 dark:text-slate-400'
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
                className={`py-2 rounded-full font-bold transition-colors ${
                  resetTab === 'verify'
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                لدي رمز استعادة مؤقت
              </button>
            </div>

            {resetErrorMsg && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                {resetErrorMsg}
              </div>
            )}

            {resetTab === 'verify' ? (
              <form onSubmit={handleVerifyResetCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الهاتف المسجل
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="07701234567"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    رمز الاستعادة المؤقت (لمرة واحدة)
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="123456"
                    className={`${INPUT_CLASS} font-mono tracking-widest tabular-nums`}
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 h-11 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
                  >
                    {loading ? 'جاري التحقق...' : 'التحقق وتعيين كلمة مرور جديدة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="h-11 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            ) : resetSubmittedMsg ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  {resetSubmittedMsg}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetSubmittedMsg('');
                      setResetTab('verify');
                    }}
                    className="flex-1 h-11 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
                  >
                    أدخلت الرمز المستلم؟ تحقق الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="h-11 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الهاتف المسجل
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="07701234567"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ملاحظة للإدارة (اختياري - مثل الاسم أو صف الطالب)
                  </label>
                  <input
                    type="text"
                    value={resetNotes}
                    onChange={(e) => setResetNotes(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 h-11 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
                  >
                    {loading ? 'جاري الإرسال...' : 'إرسال الطلب للإدارة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="h-11 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold"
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
