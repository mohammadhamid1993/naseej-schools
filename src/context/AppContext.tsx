import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AcademicYear, AuthUser, Locale, SchoolConfig, Student, ThemeMode } from '../../shared/types';
import { apiFetch, setAuthToken } from '../lib/api';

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
  | 'settings';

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
  setActiveNav: (nav: NavSection) => void;
  setActiveYearId: (id: number) => void;
  setSelectedChildId: (id: number | null) => void;
  toggleLocale: () => void;
  toggleTheme: () => void;
  showToast: (type: 'success' | 'error', message: string) => void;
  loginSuccess: (token: string, user: AuthUser) => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshNotificationsCount: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [school, setSchool] = useState<SchoolConfig | null>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [activeYearId, setActiveYearId] = useState<number>(1);
  const [locale, setLocale] = useState<Locale>('ar');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [linkedChildren, setLinkedChildren] = useState<Student[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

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

  const refreshNotificationsCount = useCallback(async () => {
    try {
      const res = await apiFetch<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const me = await apiFetch<{
      user: AuthUser;
      school: SchoolConfig;
      activeYear: AcademicYear | null;
    }>('/api/auth/me');
    setUser(me.user);
    setSchool(me.school);

    const yearsRes = await apiFetch<{ academicYears: AcademicYear[] }>('/api/academic-years');
    setAcademicYears(yearsRes.academicYears);
    const active = me.activeYear ?? yearsRes.academicYears.find((y) => y.status === 'active') ?? yearsRes.academicYears[0];
    if (active) setActiveYearId(active.id);

    if (me.user.role === 'parent' || me.user.role === 'student') {
      const stuRes = await apiFetch<{ students: Student[] }>(
        `/api/students?academicYearId=${active?.id ?? 1}`
      );
      setLinkedChildren(stuRes.students);
      if (stuRes.students.length > 0) {
        setSelectedChildId((prev) => prev ?? stuRes.students[0].id);
      }
    } else {
      setLinkedChildren([]);
      setSelectedChildId(null);
    }

    await refreshNotificationsCount();
  }, [refreshNotificationsCount]);

  const loginSuccess = useCallback(
    async (token: string, loggedUser: AuthUser) => {
      setAuthToken(token);
      setUser(loggedUser);
      setActiveNav('dashboard');
      if (!loggedUser.mustChangePassword) {
        await refreshSession();
      }
    },
    [refreshSession]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setUser(null);
    setLinkedChildren([]);
    setSelectedChildId(null);
    setUnreadNotifications(0);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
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
        setActiveNav,
        setActiveYearId,
        setSelectedChildId,
        toggleLocale,
        toggleTheme,
        showToast,
        loginSuccess,
        refreshSession,
        refreshNotificationsCount,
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
