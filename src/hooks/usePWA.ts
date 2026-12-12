import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { apiFetch, getAuthToken } from '../lib/api';
import { isDataSaverOrVerySlowNetwork } from '../lib/sync';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_INSTALL_KEY = 'naseej_pwa_install_dismissed_at';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaStandalone || iosStandalone;
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function usePWA() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isDataSaver, setIsDataSaver] = useState<boolean>(() => isDataSaverOrVerySlowNetwork());
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      const ts = Number(localStorage.getItem(DISMISS_INSTALL_KEY) || 0);
      return ts > 0 && Date.now() - ts < 7 * 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });

  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  const pushSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [serverPushConfigured, setServerPushConfigured] = useState(false);
  const [activePushDevices, setActivePushDevices] = useState(0);

  // Register Service Worker cleanly via virtual:pwa-register
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        setOfflineReady(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          swRegRef.current = registration;
        }
      },
    });
    updateSwRef.current = updateSW;
  }, []);

  // Track online/offline, standalone mode, and beforeinstallprompt
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onOnline = () => {
      setIsOnline(true);
      setIsDataSaver(isDataSaverOrVerySlowNetwork());
    };
    const onOffline = () => setIsOnline(false);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIOSGuide(false);
    };

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = () => setIsInstalled(detectStandalone());

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    mql?.addEventListener?.('change', onDisplayModeChange);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      mql?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const dismissInstallBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_INSTALL_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
  }, []);

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'ios_instructions' | 'unavailable'
  > => {
    if (isInstalled) return 'accepted';
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      return choice.outcome;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return 'ios_instructions';
    }
    return 'unavailable';
  }, [deferredPrompt, isInstalled, isIOS]);

  const applyAppUpdate = useCallback(async () => {
    if (updateSwRef.current) {
      await updateSwRef.current(true);
      setNeedRefresh(false);
    } else if (swRegRef.current?.waiting) {
      swRegRef.current.waiting.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
    }
  }, []);

  const checkForUpdates = useCallback(async (): Promise<boolean> => {
    try {
      const reg = swRegRef.current || (await navigator.serviceWorker?.getRegistration());
      if (!reg) return false;
      await reg.update();
      if (reg.waiting) {
        setNeedRefresh(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const refreshPushStatus = useCallback(async () => {
    if (!pushSupported) {
      setPushPermission('unsupported');
      setPushSubscribed(false);
      return;
    }
    setPushPermission(Notification.permission);
    try {
      const reg = swRegRef.current || (await navigator.serviceWorker.ready);
      swRegRef.current = reg;
      const sub = await reg.pushManager.getSubscription();
      setPushSubscribed(Boolean(sub));
    } catch {
      setPushSubscribed(false);
    }

    if (navigator.onLine && getAuthToken()) {
      try {
        const res = await apiFetch<{
          serverConfigured: boolean;
          activeDevicesCount: number;
        }>('/api/push/status');
        setServerPushConfigured(res.serverConfigured);
        setActivePushDevices(res.activeDevicesCount);
      } catch {
        // Ignore offline/unauthenticated status checks
      }
    }
  }, [pushSupported]);

  const enableWebPush = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    setPushError(null);
    if (!pushSupported) {
      const msg = 'هذا المتصفح لا يدعم إشعارات الويب الفورية (Web Push).';
      setPushError(msg);
      return { ok: false, error: msg };
    }
    if (!navigator.onLine) {
      const msg = 'يلزم الاتصال بالإنترنت لتفعيل الإشعارات الفورية.';
      setPushError(msg);
      return { ok: false, error: msg };
    }

    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      setPushPermission(permission);
      if (permission !== 'granted') {
        const msg =
          permission === 'denied'
            ? 'تم رفض إذن الإشعارات في إعدادات المتصفح. يمكنك إعادة تفعيله من أيقونة القفل بجانب الرابط.'
            : 'لم يتم منح إذن الإشعارات بعد.';
        setPushError(msg);
        return { ok: false, error: msg };
      }

      const keyRes = await apiFetch<{ configured: boolean; publicKey: string | null }>(
        '/api/push/vapid-public-key'
      );
      setServerPushConfigured(keyRes.configured);
      if (!keyRes.configured || !keyRes.publicKey) {
        const msg = 'مفاتيح VAPID الخاصة بالخادم غير مضبوطة بعد.';
        setPushError(msg);
        return { ok: false, error: msg };
      }

      const reg = swRegRef.current || (await navigator.serviceWorker.ready);
      swRegRef.current = reg;
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        const appServerKey = urlBase64ToUint8Array(keyRes.publicKey);
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey as BufferSource,
        });
      }

      const p256dh = arrayBufferToBase64Url(subscription.getKey('p256dh'));
      const auth = arrayBufferToBase64Url(subscription.getKey('auth'));
      await apiFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          keys: { p256dh, auth },
          userAgent: navigator.userAgent,
        }),
      });

      setPushSubscribed(true);
      await refreshPushStatus();
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تفعيل الإشعارات الفورية';
      setPushError(msg);
      return { ok: false, error: msg };
    } finally {
      setPushBusy(false);
    }
  }, [pushSupported, refreshPushStatus]);

  const disableWebPush = useCallback(async (): Promise<void> => {
    setPushBusy(true);
    setPushError(null);
    try {
      const reg = swRegRef.current || (await navigator.serviceWorker?.ready);
      const sub = await reg?.pushManager?.getSubscription();
      const endpoint = sub?.endpoint;
      if (sub) {
        await sub.unsubscribe();
      }
      if (navigator.onLine && getAuthToken()) {
        await apiFetch('/api/push/unsubscribe', {
          method: 'POST',
          body: JSON.stringify(endpoint ? { endpoint } : { all: true }),
        }).catch(() => {});
      }
      setPushSubscribed(false);
      await refreshPushStatus();
    } finally {
      setPushBusy(false);
    }
  }, [refreshPushStatus]);

  const sendTestPush = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setPushBusy(true);
    setPushError(null);
    try {
      const res = await apiFetch<{ ok: boolean; sent: number; failed: number }>('/api/push/test', {
        method: 'POST',
      });
      if (res.ok) {
        return { ok: true, message: 'تم إرسال إشعار تجريبي فوري إلى جهازك.' };
      }
      return { ok: false, message: 'لم يتم تأكيد تسليم الإشعار عبر مزود الدفع.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إرسال الإشعار التجريبي';
      setPushError(msg);
      return { ok: false, message: msg };
    } finally {
      setPushBusy(false);
    }
  }, []);

  const canInstall = !isInstalled && (deferredPrompt !== null || isIOS);
  const canShowInstallBanner = canInstall && !bannerDismissed;

  return {
    isOnline,
    isDataSaver,
    isInstalled,
    isIOS,
    canInstall,
    canShowInstallBanner,
    showIOSGuide,
    setShowIOSGuide,
    dismissInstallBanner,
    promptInstall,
    needRefresh,
    offlineReady,
    applyAppUpdate,
    checkForUpdates,
    pushSupported,
    pushPermission,
    pushSubscribed,
    pushBusy,
    pushError,
    serverPushConfigured,
    activePushDevices,
    refreshPushStatus,
    enableWebPush,
    disableWebPush,
    sendTestPush,
  };
}
