import React, { useEffect, useState } from 'react';
import { Globe, Lock, Moon, Phone, ShieldCheck, Sun } from 'lucide-react';
import type { AuthUser, SchoolConfig } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch, ApiError } from '../../lib/api';

const HERO_IMG = '/src/assets/images/school_campus_hero_1797030464889.jpg';
const CREST_IMG = '/src/assets/images/school_crest_logo_1797030465136.jpg';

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

  // Forced Password Change Screen (after logging in with one-time WhatsApp reset PIN)
  if (user && user.mustChangePassword === 1) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-800 dark:text-teal-300 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                تعيين كلمة مرور جديدة إلزامي
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تم الدخول بالرمز المؤقت — يرجى تعيين كلمة مرور دائمة خاصة بك
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleForcedPasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {loading ? 'جاري الحفظ...' : 'حفظ والدخول للنظام'}
              </button>
              <button
                type="button"
                onClick={logout}
                className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950">
      {/* Form Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={schoolInfo?.logoUrl || CREST_IMG}
              alt={schoolTitle}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
            />
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{schoolTitle}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">نسيج مدارس · NASEEJ Schools</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleLocale}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1"
            >
              <Globe className="w-4 h-4" />
              <span>{locale === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="my-auto py-8 max-w-md w-full mx-auto">
          {checking ? (
            <div className="space-y-4">
              <div className="h-7 w-48 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-11 w-full bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-11 w-full bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
            </div>
          ) : bootstrapError ? (
            <div className="space-y-4">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                تعذر التحقق من جاهزية النظام
              </h1>
              <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                {bootstrapError}
              </div>
              <button
                type="button"
                onClick={loadBootstrapStatus}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-sm font-semibold transition-colors"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : needsSetup ? (
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                تأسيس حساب مدير المدرسة الأول
              </h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                النظام جاهز للتشغيل لأول مرة لنسخة <strong>{schoolTitle}</strong>. قم بإنشاء حساب مدير المدرسة
                الأساسي برقم الهاتف وكلمة مرور آمنة.
              </p>

              {errorMsg && (
                <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleBootstrapAdmin} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    اسم مدير المدرسة الكامل
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="مثال: د. أحمد عبد الله الجبوري"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الهاتف (لتسجيل الدخول)
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="07700000000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    كلمة المرور (6 أحرف على الأقل)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading ? 'جاري التأسيس...' : 'إنشاء حساب المدير والبدء'}
                </button>
              </form>
            </div>
          ) : (
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {locale === 'ar' ? 'تسجيل الدخول إلى النظام المدرسي' : 'Sign In to School Portal'}
              </h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {locale === 'ar'
                  ? 'أدخل رقم الهاتف وكلمة المرور المخصصة لحسابك من قبل إدارة المدرسة'
                  : 'Enter your registered phone number and password'}
              </p>

              {errorMsg && (
                <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {locale === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="07701234567"
                      className="w-full ps-10 pe-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {locale === 'ar' ? 'كلمة المرور أو الرمز المؤقت' : 'Password or One-Time PIN'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full ps-10 pe-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading
                    ? locale === 'ar'
                      ? 'جاري التحقق...'
                      : 'Signing in...'
                    : locale === 'ar'
                      ? 'تسجيل الدخول'
                      : 'Sign In'}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(true);
                    setResetTab('request');
                    setResetSubmittedMsg('');
                    setResetErrorMsg('');
                    setErrorMsg('');
                  }}
                  className="text-teal-800 dark:text-teal-400 hover:underline font-medium"
                >
                  {locale === 'ar'
                    ? 'نسيت كلمة المرور؟ استعادة الحساب عبر الإدارة'
                    : 'Forgot password? Recover via Admin'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="text-xs text-slate-400 dark:text-slate-500">
          {schoolTitle} · {locale === 'ar' ? 'منظومة إدارة مستقلة بالكامل' : 'Dedicated Single-School Instance'}
        </div>
      </div>

      {/* Campus Hero Column */}
      <div className="hidden lg:block lg:col-span-7 relative overflow-hidden">
        <img
          src={HERO_IMG}
          alt={schoolTitle}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-end p-12 text-white">
          <div className="max-w-xl">
            <div className="text-xs font-medium tracking-wide text-teal-300 mb-2">
              {locale === 'ar' ? 'نسيج مدارس · نظام المدارس الأهلية العراقية' : 'NASEEJ Schools · Iraqi Private School Platform'}
            </div>
            <h2 className="text-3xl font-bold leading-snug">{schoolTitle}</h2>
            <p className="mt-3 text-sm text-slate-200 leading-relaxed">
              {locale === 'ar'
                ? 'منظومة إدارية ومالية وأكاديمية متكاملة تربط الإدارة والمدرسين والطلاب وأولياء الأمور في بيئة آمنة ومستقلة.'
                : 'Integrated academic, financial, and administrative system connecting principal, staff, teachers, students, and parents.'}
            </p>
          </div>
        </div>
      </div>

      {/* Password Reset Request & Code Verification Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                استعادة كلمة المرور
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                اطلب رمزاً مؤقتاً من مدير المدرسة عبر واتساب، أو أدخل الرمز الذي استلمته لتعيين كلمة مرور جديدة.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetTab('request');
                  setResetErrorMsg('');
                  setResetSubmittedMsg('');
                }}
                className={`py-2 rounded-md font-medium ${
                  resetTab === 'request' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-500'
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
                className={`py-2 rounded-md font-medium ${
                  resetTab === 'verify' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-500'
                }`}
              >
                لدي رمز استعادة مؤقت
              </button>
            </div>

            {resetErrorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {resetErrorMsg}
              </div>
            )}

            {resetTab === 'verify' ? (
              <form onSubmit={handleVerifyResetCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الهاتف المسجل
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="07701234567"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    رمز الاستعادة المؤقت (لمرة واحدة)
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tracking-widest tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-teal-800 text-white text-sm font-semibold"
                  >
                    {loading ? 'جاري التحقق...' : 'التحقق وتعيين كلمة مرور جديدة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            ) : resetSubmittedMsg ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                  {resetSubmittedMsg}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetSubmittedMsg('');
                      setResetTab('verify');
                    }}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-teal-800 text-white text-xs font-semibold"
                  >
                    أدخلت الرمز المستلم؟ تحقق الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الهاتف المسجل
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="07701234567"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    ملاحظة للإدارة (اختياري - مثل الاسم أو صف الطالب)
                  </label>
                  <input
                    type="text"
                    value={resetNotes}
                    onChange={(e) => setResetNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-teal-800 text-white text-sm font-semibold"
                  >
                    {loading ? 'جاري الإرسال...' : 'إرسال الطلب للإدارة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm"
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
