import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AcademicYear, AuthUser, Locale, SchoolConfig, Student, ThemeMode } from '../../shared/types';
import { usePWA } from '../hooks/usePWA';
import { apiFetch, getAuthToken, setAuthToken, setOfflineScopeKey } from '../lib/api';
import {
  clearUserOfflineData,
  getOfflineDataset,
  getOfflineStorageStats,
  getSyncMeta,
  makeScopeKey,
  pruneCachedEndpoints,
  restoreOfflineSession,
  saveOfflineSession,
} from '../lib/indexeddb';
import { runDeltaSync } from '../lib/sync';

export type NavSection =
  | 'dashboard'
  | 'school_structure'
  | 'students'
  | 'parents'
  | 'staff'
  | 'attendance'
  | 'exams'
  | 'homework'
  | 'schedules'
  | 'behavior'
  | 'finance'
  | 'communications'
  | 'documents'
  | 'reports_excel'
  | 'search'
  | 'security_admin'
  | 'settings'
  | 'app_pwa';

const VALID_SECTIONS = new Set<NavSection>([
  'dashboard',
  'school_structure',
  'students',
  'parents',
  'staff',
  'attendance',
  'exams',
  'homework',
  'schedules',
  'behavior',
  'finance',
  'communications',
  'documents',
  'reports_excel',
  'search',
  'security_admin',
  'settings',
  'app_pwa',
]);

export interface OfflineStorageStats {
  localDataBytes: number;
  datasetsCount: number;
  pendingOutboxCount: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}

interface AppContextValue {
  user: AuthUser | null;
  school: SchoolConfig | null;
  academicYears: AcademicYear[];
  activeYearId: number;
  locale: Locale;
  theme: ThemeMode;
  activeNav: NavSection;
  unreadNotifications: number;
  linkedChildren: Student[];
  selectedChildId: number | null;
  toast: { type: 'success' | 'error'; message: string } | null;
  isOfflineReadOnly: boolean;
  lastSyncAt: string | null;
  syncBusy: boolean;
  storageStats: OfflineStorageStats | null;
  pwa: ReturnType<typeof usePWA>;
  studentOverviewId: number | null;
  commandPaletteOpen: boolean;
  setActiveNav: (nav: NavSection) => void;
  setActiveYearId: (id: number) => void;
  setSelectedChildId: (id: number | null) => void;
  openStudentOverview: (studentId: number | null) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleLocale: () => void;
  toggleTheme: () => void;
  showToast: (type: 'success' | 'error', message: string) => void;
  loginSuccess: (token: string, user: AuthUser) => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshNotificationsCount: () => Promise<void>;
  syncNow: (forceFull?: boolean) => Promise<void>;
  refreshStorageStats: () => Promise<void>;
  clearLocalCache: (coreOnly?: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const pwa = usePWA();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [school, setSchool] = useState<SchoolConfig | null>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [activeYearId, setActiveYearId] = useState<number>(1);
  const [locale, setLocale] = useState<Locale>('ar');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeNav, setActiveNav] = useState<NavSection>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const sec = new URLSearchParams(window.location.search).get('section') as NavSection | null;
    return sec && VALID_SECTIONS.has(sec) ? sec : 'dashboard';
  });
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [linkedChildren, setLinkedChildren] = useState<Student[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [storageStats, setStorageStats] = useState<OfflineStorageStats | null>(null);
  const [scopeKey, setScopeKey] = useState<string | null>(null);
  const [studentOverviewId, setStudentOverviewId] = useState<number | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const refreshStorageStats = useCallback(async (targetScope?: string) => {
    const activeScope = targetScope || scopeKey;
    if (!activeScope) {
      setStorageStats(null);
      return;
    }
    const stats = await getOfflineStorageStats(activeScope);
    setStorageStats(stats);
  }, [scopeKey]);

  const refreshNotificationsCount = useCallback(async () => {
    try {
      const res = await apiFetch<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount);
    } catch {
      // Ignore if unauthenticated or offline without cache
    }
  }, []);

  const runSyncInternal = useCallback(
    async (targetScope: string, yearId: number, forceFull = false, isBackground = false) => {
      if (!targetScope) return 0;
      setSyncBusy(true);
      try {
        const res = await runDeltaSync({
          scopeKey: targetScope,
          academicYearId: yearId,
          forceFull,
          isBackground,
        });
        if (res.syncedAt) {
          setLastSyncAt(res.syncedAt);
        }
        await refreshStorageStats(targetScope);
        return res.flushedCount ?? 0;
      } finally {
        setSyncBusy(false);
      }
    },
    [refreshStorageStats]
  );

  const syncNow = useCallback(
    async (forceFull = false) => {
      if (!scopeKey) return;
      if (!navigator.onLine) {
        showToast('error', locale === 'ar' ? 'لا يوجد اتصال بالإنترنت للمزامنة الآن.' : 'No internet connection to sync now.');
        return;
      }
      const flushed = await runSyncInternal(scopeKey, activeYearId, forceFull, false);
      await refreshNotificationsCount();
      showToast(
        'success',
        flushed > 0
          ? locale === 'ar'
            ? `تمت مزامنة البيانات ورفع ${flushed} عملية معلقة بنجاح.`
            : `Synced data and uploaded ${flushed} queued change(s).`
          : locale === 'ar'
            ? 'تمت مزامنة البيانات بنجاح.'
            : 'Data synced successfully.'
      );
    },
    [scopeKey, activeYearId, runSyncInternal, refreshNotificationsCount, showToast, locale]
  );

  const clearLocalCache = useCallback(
    async (coreOnly = false) => {
      if (!scopeKey) return;
      if (coreOnly) {
        await pruneCachedEndpoints(scopeKey, true);
      } else {
        await clearUserOfflineData(scopeKey);
        if (user) {
          await saveOfflineSession({
            scopeKey,
            user,
            school,
            academicYears,
            activeYearId,
            authToken: getAuthToken(),
          });
        }
        setLastSyncAt(null);
      }
      await refreshStorageStats(scopeKey);
      showToast(
        'success',
        coreOnly
          ? locale === 'ar'
            ? 'تم تنظيف الملفات المؤقتة.'
            : 'Temporary endpoint cache cleared.'
          : locale === 'ar'
            ? 'تم مسح البيانات المحلية المخزنة.'
            : 'Local offline data cleared.'
      );
    },
    [scopeKey, user, school, academicYears, activeYearId, refreshStorageStats, showToast, locale]
  );

  const refreshSession = useCallback(async () => {
    const me = await apiFetch<{
      user: AuthUser;
      school: SchoolConfig;
      activeYear: AcademicYear | null;
    }>('/api/auth/me');
    setUser(me.user);
    setSchool(me.school);

    const nextScope = makeScopeKey(me.school?.instanceCode, me.user.id);
    if (scopeKey && scopeKey !== nextScope) {
      await clearUserOfflineData(scopeKey);
    }
    setScopeKey(nextScope);
    setOfflineScopeKey(nextScope);

    const yearsRes = await apiFetch<{ academicYears: AcademicYear[] }>('/api/academic-years');
    setAcademicYears(yearsRes.academicYears);
    const active = me.activeYear ?? yearsRes.academicYears.find((y) => y.status === 'active') ?? yearsRes.academicYears[0];
    const resolvedYearId = active?.id ?? 1;
    if (active) setActiveYearId(active.id);

    if (me.user.role === 'parent' || me.user.role === 'student') {
      const stuRes = await apiFetch<{ students: Student[] }>(`/api/students?academicYearId=${resolvedYearId}`);
      setLinkedChildren(stuRes.students);
      if (stuRes.students.length > 0) {
        setSelectedChildId((prev) => prev ?? stuRes.students[0].id);
      }
    } else {
      setLinkedChildren([]);
      setSelectedChildId(null);
    }

    await saveOfflineSession({
      scopeKey: nextScope,
      user: me.user,
      school: me.school,
      academicYears: yearsRes.academicYears,
      activeYearId: resolvedYearId,
      authToken: getAuthToken(),
    });

    await refreshNotificationsCount();
    await pwa.refreshPushStatus();

    const meta = await getSyncMeta(nextScope);
    if (meta?.lastSyncAt) setLastSyncAt(meta.lastSyncAt);

    void runSyncInternal(nextScope, resolvedYearId, false, true);
  }, [scopeKey, refreshNotificationsCount, pwa, runSyncInternal]);

  // Restore offline session cleanly on app start (supports cold start while offline!)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const restored = await restoreOfflineSession();
      if (!restored || cancelled) return;

      const { snapshot, token } = restored;
      setScopeKey(snapshot.scopeKey);
      setOfflineScopeKey(snapshot.scopeKey);
      setUser(snapshot.user);
      setSchool(snapshot.school);
      setAcademicYears(snapshot.academicYears);
      setActiveYearId(snapshot.activeYearId);
      if (token) setAuthToken(token);

      if (snapshot.user.role === 'parent' || snapshot.user.role === 'student') {
        const cachedStudents = await getOfflineDataset<Student[]>(snapshot.scopeKey, 'students');
        if (cachedStudents?.data && !cancelled) {
          setLinkedChildren(cachedStudents.data);
          if (cachedStudents.data.length > 0) {
            setSelectedChildId(cachedStudents.data[0].id);
          }
        }
      }

      const meta = await getSyncMeta(snapshot.scopeKey);
      if (meta?.lastSyncAt && !cancelled) {
        setLastSyncAt(meta.lastSyncAt);
      }
      await refreshStorageStats(snapshot.scopeKey);

      if (navigator.onLine && token) {
        try {
          const me = await apiFetch<{ user: AuthUser; school: SchoolConfig; activeYear: AcademicYear | null }>('/api/auth/me');
          if (!cancelled) {
            setUser(me.user);
            setSchool(me.school);
            void runSyncInternal(snapshot.scopeKey, snapshot.activeYearId, false, true);
            void refreshNotificationsCount();
            void pwa.refreshPushStatus();
          }
        } catch (err) {
          const status = (err as { status?: number })?.status;
          if (status === 401 && !cancelled) {
            // Session revoked or expired on server -> wipe local session
            await clearUserOfflineData(snapshot.scopeKey);
            setAuthToken(null);
            setOfflineScopeKey(null);
            setScopeKey(null);
            setUser(null);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-sync when connectivity returns
  useEffect(() => {
    if (pwa.isOnline && user && scopeKey && getAuthToken()) {
      void runSyncInternal(scopeKey, activeYearId, false, true).then((flushed) => {
        if (flushed > 0) {
          showToast(
            'success',
            locale === 'ar'
              ? `عاد الاتصال — تم رفع ${flushed} عملية مسجلة دون إنترنت.`
              : `Back online — synced ${flushed} offline change(s).`
          );
        }
      });
      void refreshNotificationsCount();
    }
  }, [pwa.isOnline, user, scopeKey, activeYearId, runSyncInternal, refreshNotificationsCount, showToast, locale]);

  // Handle Service Worker deep-link navigation & real-time badge refresh messages
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NAVIGATE_SECTION') {
        const sec = event.data.section as NavSection;
        if (sec && VALID_SECTIONS.has(sec)) {
          setActiveNav(sec);
        }
      } else if (event.data?.type === 'PUSH_RECEIVED') {
        void refreshNotificationsCount();
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [refreshNotificationsCount]);

  const loginSuccess = useCallback(
    async (token: string, loggedUser: AuthUser) => {
      // If another account was cached locally on this device, wipe it immediately before loading the new account
      const prevScope = scopeKey;
      const candidateScope = makeScopeKey(school?.instanceCode, loggedUser.id);
      if (prevScope && prevScope !== candidateScope) {
        await clearUserOfflineData(prevScope);
      }

      setAuthToken(token);
      setUser(loggedUser);
      setActiveNav('dashboard');
      if (!loggedUser.mustChangePassword) {
        await refreshSession();
      }
    },
    [scopeKey, school?.instanceCode, refreshSession]
  );

  const logout = useCallback(async () => {
    const activeScope = scopeKey;
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setOfflineScopeKey(null);
    await clearUserOfflineData(activeScope || undefined);
    setScopeKey(null);
    setUser(null);
    setLinkedChildren([]);
    setSelectedChildId(null);
    setUnreadNotifications(0);
    setLastSyncAt(null);
    setStorageStats(null);
  }, [scopeKey]);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const isOfflineReadOnly = !pwa.isOnline || !getAuthToken();

  const openStudentOverview = useCallback((studentId: number | null) => {
    setStudentOverviewId(studentId);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        school,
        academicYears,
        activeYearId,
        locale,
        theme,
        activeNav,
        unreadNotifications,
        linkedChildren,
        selectedChildId,
        toast,
        isOfflineReadOnly,
        lastSyncAt,
        syncBusy,
        storageStats,
        pwa,
        studentOverviewId,
        commandPaletteOpen,
        setActiveNav,
        setActiveYearId,
        setSelectedChildId,
        openStudentOverview,
        setCommandPaletteOpen,
        toggleLocale,
        toggleTheme,
        showToast,
        loginSuccess,
        refreshSession,
        refreshNotificationsCount,
        syncNow,
        refreshStorageStats,
        clearLocalCache,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
