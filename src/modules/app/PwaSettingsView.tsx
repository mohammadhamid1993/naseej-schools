import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { SectionHeader, StatCard } from '../../components/ui/Primitives';
import { useApp } from '../../context/AppContext';

function formatBytes(bytes: number | null | undefined, locale: 'ar' | 'en'): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) {
    return locale === 'ar' ? 'غير متاح' : 'N/A';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSyncTime(iso: string | null, locale: 'ar' | 'en'): string {
  if (!iso) return locale === 'ar' ? 'لم تتم المزامنة بعد' : 'Not synced yet';
  try {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-IQ' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function PwaSettingsView() {
  const {
    user,
    locale,
    pwa,
    lastSyncAt,
    syncBusy,
    storageStats,
    syncNow,
    clearLocalCache,
    showToast,
  } = useApp();

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const isAr = locale === 'ar';

  const roleOfflineSummary = (() => {
    switch (user?.role) {
      case 'student':
        return isAr
          ? 'بياناتك الأساسية، جدول الدروس والامتحانات، الدرجات المعتمدة، الواجبات، السلوك، والإعلانات.'
          : 'Your profile, schedules & exams, approved grades, homework, behavior, and announcements.';
      case 'parent':
        return isAr
          ? 'بيانات الأبناء المرتبطين، جداولهم، الدرجات المعتمدة، الواجبات، السلوك، الإعلانات، والأقساط والإيصالات الخاصة بهم.'
          : 'Linked children profiles, schedules, approved grades, homework, behavior, notices, and their financial receipts.';
      case 'teacher':
        return isAr
          ? 'جدول حصصك، صفوفك، المواد المكلف بها، الواجبات، والطلاب المرتبطين بفصولك.'
          : 'Your assigned classes, subjects, schedules, homework, and classroom student rosters.';
      case 'accountant':
        return isAr
          ? 'دليل الطلاب وأولياء الأمور، خطط الرسوم، السجل المالي والإيصالات، والتعميمات.'
          : 'Students & guardians directory, tuition plans, financial ledger & receipts, and notices.';
      default:
        return isAr
          ? 'الصفوف والشعب، الموظفون، دليل الطلاب وأولياء الأمور، الجداول، الامتحانات، الواجبات، الماليات، والإعلانات.'
          : 'Classes, staff, students & guardians, schedules, exams, homework, finance records, and notices.';
    }
  })();

  async function handleInstallClick() {
    const outcome = await pwa.promptInstall();
    if (outcome === 'accepted') {
      showToast('success', isAr ? 'تم بدء تثبيت التطبيق على جهازك.' : 'App installation started.');
    } else if (outcome === 'unavailable') {
      showToast(
        'error',
        isAr
          ? 'افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
          : 'Use your browser menu to install or add the app to your Home Screen.'
      );
    }
  }

  async function handleEnablePush() {
    const res = await pwa.enableWebPush();
    if (res.ok) {
      showToast('success', isAr ? 'تم تفعيل الإشعارات الفورية على هذا الجهاز بنجاح.' : 'Push notifications enabled.');
    } else if (res.error) {
      showToast('error', res.error);
    }
  }

  async function handleDisablePush() {
    await pwa.disableWebPush();
    showToast('success', isAr ? 'تم إيقاف الإشعارات الفورية على هذا الجهاز.' : 'Push notifications disabled.');
  }

  async function handleTestPush() {
    const res = await pwa.sendTestPush();
    showToast(res.ok ? 'success' : 'error', res.message);
  }

  async function handleCheckUpdates() {
    setCheckingUpdate(true);
    try {
      const found = await pwa.checkForUpdates();
      if (found) {
        showToast('success', isAr ? 'يتوفر تحديث جديد للتطبيق جاهز للتثبيت.' : 'An app update is ready to install.');
      } else {
        showToast('success', isAr ? 'أنت تستخدم أحدث إصدار من التطبيق.' : 'You are on the latest version.');
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  const pushStatValue = !pwa.pushSupported
    ? isAr
      ? 'غير مدعوم'
      : 'Unsupported'
    : pwa.pushSubscribed
      ? isAr
        ? 'مفعّلة'
        : 'Enabled'
      : pwa.pushPermission === 'denied'
        ? isAr
          ? 'مرفوضة'
          : 'Blocked'
        : isAr
          ? 'غير مفعّلة'
          : 'Off';

  const pushStatTone = pwa.pushSubscribed
    ? 'green'
    : pwa.pushPermission === 'denied'
      ? 'red'
      : 'amber';

  return (
    <div className="space-y-5">
      <SectionHeader
        title={isAr ? 'التطبيق والإشعارات والعمل دون إنترنت' : 'App, Push & Offline Storage'}
        subtitle={
          isAr
            ? 'إدارة تثبيت التطبيق، التنبيهات الفورية، المزامنة التلقائية، ومساحة التخزين المحلية'
            : 'Manage installation, Web Push notifications, delta sync, and local IndexedDB storage'
        }
        action={
          <button
            type="button"
            onClick={() => void syncNow(false)}
            disabled={!pwa.isOnline || syncBusy}
            className="h-10 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
            <span>{syncBusy ? (isAr ? 'جاري المزامنة...' : 'Syncing...') : isAr ? 'مزامنة الآن' : 'Sync Now'}</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label={isAr ? 'وضع التشغيل' : 'Runtime Mode'}
          value={pwa.isInstalled ? (isAr ? 'تطبيق مثبّت' : 'Installed PWA') : isAr ? 'متصفح الويب' : 'Browser'}
          subtext={formatSyncTime(lastSyncAt, locale)}
          tone="teal"
          icon={<Smartphone className="w-4 h-4" />}
        />
        <StatCard
          label={isAr ? 'الإشعارات الفورية' : 'Push Alerts'}
          value={pushStatValue}
          subtext={
            pwa.activePushDevices > 0
              ? isAr
                ? `${pwa.activePushDevices} جهاز مرتبط`
                : `${pwa.activePushDevices} active device(s)`
              : isAr
                ? 'غير مرتبط بأجهزة نشطة'
                : 'No active devices'
          }
          tone={pushStatTone}
          icon={<Bell className="w-4 h-4" />}
        />
        <StatCard
          label={isAr ? 'حالة الشبكة' : 'Connectivity'}
          value={pwa.isOnline ? (isAr ? 'متصل' : 'Online') : isAr ? 'دون إنترنت' : 'Offline'}
          subtext={pwa.isDataSaver ? (isAr ? 'توفير البيانات نشط' : 'Data-Saver') : isAr ? 'المزامنة جاهزة' : 'Sync ready'}
          tone={pwa.isOnline ? 'green' : 'amber'}
          icon={pwa.isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
        />
        <StatCard
          label={isAr ? 'البيانات المحلية' : 'Local Cache'}
          value={formatBytes(storageStats?.localDataBytes ?? 0, locale)}
          subtext={`${storageStats?.datasetsCount ?? 0} ${isAr ? 'مجموعة محفوظة' : 'datasets'}`}
          tone="neutral"
          icon={<HardDrive className="w-4 h-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Card 1: Web Push Notifications */}
        <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
            <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100">
                {isAr ? 'تنبيهات وإشعارات الجهاز (Web Push)' : 'Device Push Notifications'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'تصلك حتى عند إغلاق المتصفح وتفتح القسم المطلوب مباشرة عند النقر'
                  : 'Delivered even when closed and deep-link directly to the target section'}
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1 leading-relaxed">
            <div className="font-bold text-[#1A1C22] dark:text-slate-100">
              {isAr ? 'تشمل الإشعارات حسب صلاحيتك:' : 'Notifications included for your role:'}
            </div>
            <p>
              {isAr
                ? 'الإعلانات المدرسية، الرسائل الإدارية، اعتماد الدرجات والنتائج، الواجبات الجديدة، تنبيهات الغياب والتأخير، جداول الامتحانات، تنبيهات السلوك، وإيصالات الدفع المالية.'
                : 'School announcements, admin messages, grade approvals, homework, absence/late alerts, exam schedules, behavior alerts, and fee receipts.'}
            </p>
          </div>

          {!pwa.serverPushConfigured && pwa.isOnline && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              {isAr
                ? 'مفاتيح VAPID غير مفعّلة على الخادم الإنتاجي بعد. أضف VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY في إعدادات Cloudflare Workers لتسليم الإشعارات الحقيقية.'
                : 'Server VAPID keys are not configured yet. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Cloudflare Workers Secrets.'}
            </div>
          )}

          {pwa.pushPermission === 'denied' && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
              {isAr
                ? 'تم حظر الإشعارات في إعدادات المتصفح لهذا الموقع. لإعادة تفعيلها، افتح إعدادات الموقع من شريط العنوان واسمح بالإشعارات ثم أعد المحاولة.'
                : 'Notifications are blocked in browser site settings. Allow notifications for this site in the address bar and try again.'}
            </div>
          )}

          {pwa.pushError && pwa.pushPermission !== 'denied' && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200">
              {pwa.pushError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!pwa.pushSubscribed ? (
              <button
                type="button"
                onClick={() => void handleEnablePush()}
                disabled={pwa.pushBusy || !pwa.pushSupported || !pwa.isOnline}
                className="h-10 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  {pwa.pushBusy
                    ? isAr
                      ? 'جاري التفعيل...'
                      : 'Enabling...'
                    : isAr
                      ? 'تفعيل الإشعارات الفورية'
                      : 'Enable Push Notifications'}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleTestPush()}
                  disabled={pwa.pushBusy || !pwa.isOnline}
                  className="h-10 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إرسال إشعار تجريبي' : 'Send Test Notification'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisablePush()}
                  disabled={pwa.pushBusy}
                  className="h-10 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إيقاف الإشعارات' : 'Disable Push'}</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Card 2: Installation & App Updates */}
        <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
            <div className="w-10 h-10 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100">
                {isAr ? 'تثبيت التطبيق والتحديثات' : 'App Installation & Updates'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'يدعم Android و iPhone و iPad وأجهزة الكمبيوتر عبر آلية المتصفح الرسمية'
                  : 'Supports Android, iPhone, iPad, and Desktop via native browser install'}
              </p>
            </div>
          </div>

          {pwa.isInstalled ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? 'التطبيق مثبّت بالفعل على هذا الجهاز ويعمل كـ تطبيق مستقل.'
                  : 'The app is already installed and running in standalone mode.'}
              </span>
            </div>
          ) : pwa.isIOS ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr
                  ? 'على أجهزة iPhone و iPad يتم التثبيت من متصفح Safari عبر زر المشاركة ثم اختيار «إضافة إلى الشاشة الرئيسية».'
                  : 'On iPhone and iPad, install from Safari using the Share button and selecting "Add to Home Screen".'}
              </div>
              <button
                type="button"
                onClick={() => pwa.setShowIOSGuide(true)}
                className="h-10 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تثبيت التطبيق (خطوات iOS)' : 'Install App (iOS Steps)'}</span>
              </button>
            </div>
          ) : pwa.canInstall ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr
                  ? 'التطبيق جاهز للتثبيت المباشر على الشاشة الرئيسية لفتح أسرع واستهلاك بيانات أقل.'
                  : 'This app is ready to install on your home screen or desktop for faster launch and lower bandwidth.'}
              </div>
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="h-10 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تثبيت التطبيق' : 'Install App'}</span>
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isAr
                ? 'إذا لم يظهر زر التثبيت التلقائي في المتصفح حالياً، افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
                : 'If the browser prompt is not active, open your browser menu and select "Install app" or "Add to Home Screen".'}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {pwa.needRefresh
                ? isAr
                  ? 'يتوفر إصدار جديد جاهز للتطبيق دون مسح بياناتك.'
                  : 'A new version is ready to activate without clearing offline data.'
                : isAr
                  ? 'التحقق من وجود تحديثات للملفات الأساسية'
                  : 'Check for core app shell updates'}
            </div>
            {pwa.needRefresh ? (
              <button
                type="button"
                onClick={() => void pwa.applyAppUpdate()}
                className="h-9 px-4 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isAr ? 'تحديث التطبيق الآن' : 'Update App Now'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleCheckUpdates()}
                disabled={checkingUpdate || !pwa.isOnline}
                className="h-9 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'التحقق من وجود تحديث' : 'Check for Updates'}</span>
              </button>
            )}
          </div>
        </section>

        {/* Card 3: Delta Sync & Bandwidth Saving */}
        <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
            <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100">
                {isAr ? 'العمل دون إنترنت والمزامنة التلقائية' : 'Offline Mode & Smart Delta Sync'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {isAr ? 'آخر مزامنة: ' : 'Last sync: '}
                <span className="font-semibold text-[#1A1C22] dark:text-slate-100">
                  {formatSyncTime(lastSyncAt, locale)}
                </span>
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
            <div className="font-bold text-[#1A1C22] dark:text-slate-100">
              {isAr ? 'البيانات المخزنة محلياً حسب صلاحياتك:' : 'Role-scoped offline dataset:'}
            </div>
            <p>{roleOfflineSummary}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr
                ? 'لا يتم تخزين كلمات المرور محلياً أبداً، وتُمسح بياناتك المحلية تلقائياً عند تسجيل الخروج. يتم تحميل مرفقات R2 الكبيرة عند الطلب فقط لتقليل استهلاك الإنترنت.'
                : 'Passwords are never cached locally and offline data wipes automatically on logout. Large R2 attachments download only on demand.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void syncNow(false)}
              disabled={!pwa.isOnline || syncBusy}
              className="h-10 px-4 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'مزامنة التغييرات الآن' : 'Sync Delta Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => void syncNow(true)}
              disabled={!pwa.isOnline || syncBusy}
              className="h-10 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {isAr ? 'تحديث كامل للبيانات' : 'Full Resync'}
            </button>
          </div>
        </section>

        {/* Card 4: Storage & Cache Management */}
        <section className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
            <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1C22] dark:text-slate-100">
                {isAr ? 'إدارة مساحة التخزين المؤقت' : 'Local Storage & Cache Control'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'التحكم في حجم البيانات المحفوظة على الهاتف عبر IndexedDB'
                  : 'Inspect and prune local IndexedDB cache usage'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 border border-slate-200/70 dark:border-slate-800 rounded-2xl divide-x divide-x-reverse divide-slate-200/70 dark:divide-slate-800 bg-[#F7F7F5] dark:bg-[#111216] text-xs">
            <div className="p-3.5">
              <div className="text-slate-500 dark:text-slate-400">
                {isAr ? 'بيانات حسابك المحفوظة' : 'Account Offline Size'}
              </div>
              <div className="mt-1 text-base font-bold tabular-nums text-[#1A1C22] dark:text-slate-100">
                {formatBytes(storageStats?.localDataBytes ?? 0, locale)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-slate-500 dark:text-slate-400">
                {isAr ? 'حصة المتصفح المستخدمة' : 'Browser Storage Usage'}
              </div>
              <div className="mt-1 text-base font-bold tabular-nums text-[#1A1C22] dark:text-slate-100">
                {storageStats?.browserUsageBytes !== null && storageStats?.browserUsageBytes !== undefined
                  ? formatBytes(storageStats.browserUsageBytes, locale)
                  : isAr
                    ? 'محسّن'
                    : 'Optimized'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void clearLocalCache(true)}
              className="h-10 px-4 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'تنظيف الملفات المؤقتة' : 'Clean Temp Cache'}</span>
            </button>

            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="h-10 px-4 rounded-full border border-rose-200 dark:border-rose-800/70 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                {isAr ? 'مسح البيانات المحلية' : 'Clear Local Offline Data'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearAll(false);
                    void clearLocalCache(false);
                  }}
                  className="h-10 px-4 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold"
                >
                  {isAr ? 'تأكيد المسح' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="h-10 px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
