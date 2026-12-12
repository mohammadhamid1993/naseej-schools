import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Home,
  LayoutGrid,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Shield,
  Smartphone,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ROLE_LABELS } from '../../../shared/i18n';
import { hasAnyPermission, hasPermission, type Permission } from '../../../shared/permissions';
import type { AppNotification } from '../../../shared/types';
import { type NavSection, useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';

interface NavItem {
  id: NavSection;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredAny?: Permission[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    labelAr: 'الرئيسية',
    labelEn: 'Overview',
    shortAr: 'الرئيسية',
    shortEn: 'Home',
    icon: Home,
  },
  {
    id: 'school_structure',
    labelAr: 'الهيكل الدراسي والسنوات',
    labelEn: 'Structure & Years',
    shortAr: 'الهيكل',
    shortEn: 'Structure',
    icon: Building2,
    requiredAny: ['academics.manage_structure', 'school.manage_years_archive'],
  },
  {
    id: 'students',
    labelAr: 'الطلاب',
    labelEn: 'Students',
    shortAr: 'الطلاب',
    shortEn: 'Students',
    icon: GraduationCap,
    requiredAny: ['students.view_all', 'students.manage'],
  },
  {
    id: 'parents',
    labelAr: 'أولياء الأمور',
    labelEn: 'Parents',
    shortAr: 'الأهالي',
    shortEn: 'Parents',
    icon: Users,
    requiredAny: ['parents.manage'],
  },
  {
    id: 'staff',
    labelAr: 'المدرسون والموظفون',
    labelEn: 'Staff & Leaves',
    shortAr: 'الكادر',
    shortEn: 'Staff',
    icon: Briefcase,
    requiredAny: ['staff.view', 'staff.manage'],
  },
  {
    id: 'attendance',
    labelAr: 'الحضور والغياب',
    labelEn: 'Attendance',
    shortAr: 'الحضور',
    shortEn: 'Attend',
    icon: UserCheck,
  },
  {
    id: 'exams',
    labelAr: 'الامتحانات والدرجات',
    labelEn: 'Exams & Grades',
    shortAr: 'الدرجات',
    shortEn: 'Grades',
    icon: Award,
  },
  {
    id: 'homework',
    labelAr: 'الواجبات المدرسية',
    labelEn: 'Homework',
    shortAr: 'الواجبات',
    shortEn: 'Tasks',
    icon: BookOpen,
  },
  {
    id: 'schedules',
    labelAr: 'الجداول والامتحانات',
    labelEn: 'Timetables',
    shortAr: 'الجداول',
    shortEn: 'Schedule',
    icon: Calendar,
  },
  {
    id: 'behavior',
    labelAr: 'السلوك والانضباط',
    labelEn: 'Behavior',
    shortAr: 'السلوك',
    shortEn: 'Behavior',
    icon: ClipboardCheck,
  },
  {
    id: 'finance',
    labelAr: 'الإدارة المالية',
    labelEn: 'Finance',
    shortAr: 'المالية',
    shortEn: 'Finance',
    icon: Wallet,
    requiredAny: ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children'],
  },
  {
    id: 'communications',
    labelAr: 'الإعلانات والرسائل',
    labelEn: 'Communications',
    shortAr: 'التواصل',
    shortEn: 'Messages',
    icon: MessageSquare,
  },
  {
    id: 'documents',
    labelAr: 'المستندات والطباعة',
    labelEn: 'Official PDFs',
    shortAr: 'الوثائق',
    shortEn: 'PDFs',
    icon: FileText,
    requiredAny: ['documents.issue_official'],
  },
  {
    id: 'reports_excel',
    labelAr: 'التقارير وExcel',
    labelEn: 'Reports & Excel',
    shortAr: 'التقارير',
    shortEn: 'Reports',
    icon: FileSpreadsheet,
    requiredAny: ['excel.import_export', 'finance.view_reports', 'attendance.view_reports'],
  },
  {
    id: 'search',
    labelAr: 'البحث الشامل',
    labelEn: 'Global Search',
    shortAr: 'البحث',
    shortEn: 'Search',
    icon: Search,
    requiredAny: ['search.global'],
  },
  {
    id: 'security_admin',
    labelAr: 'الحسابات والأمان والنسخ',
    labelEn: 'Security & Backups',
    shortAr: 'الأمان',
    shortEn: 'Security',
    icon: Shield,
    requiredAny: ['users.manage_accounts', 'password_reset.handle', 'audit.view', 'backup.manage'],
  },
  {
    id: 'settings',
    labelAr: 'إعدادات المدرسة',
    labelEn: 'School Settings',
    shortAr: 'الإعدادات',
    shortEn: 'Settings',
    icon: Settings,
    requiredAny: ['school.manage_settings'],
  },
  {
    id: 'app_pwa',
    labelAr: 'التطبيق والإشعارات',
    labelEn: 'App & Offline',
    shortAr: 'التطبيق',
    shortEn: 'App',
    icon: Smartphone,
  },
];

function useAutoScreenMode() {
  const [mode, setMode] = useState<{ isShortLandscape: boolean }>({ isShortLandscape: false });

  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setMode({ isShortLandscape: w < 1024 && w > h && h < 500 });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return mode;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    school,
    academicYears,
    activeYearId,
    setActiveYearId,
    locale,
    theme,
    activeNav,
    setActiveNav,
    unreadNotifications,
    refreshNotificationsCount,
    linkedChildren,
    selectedChildId,
    setSelectedChildId,
    toggleLocale,
    toggleTheme,
    logout,
    pwa,
    lastSyncAt,
    syncBusy,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const { isShortLandscape } = useAutoScreenMode();

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!user) return false;
    if (!item.requiredAny) return true;
    return hasAnyPermission(user.role, item.requiredAny);
  });

  const dockIdsByRole: Record<string, NavSection[]> = {
    principal: ['dashboard', 'students', 'attendance', 'finance'],
    vice_admin: ['dashboard', 'students', 'attendance', 'schedules'],
    accountant: ['dashboard', 'finance', 'reports_excel', 'communications'],
    teacher: ['dashboard', 'attendance', 'exams', 'homework'],
    student: ['dashboard', 'schedules', 'exams', 'homework'],
    parent: ['dashboard', 'schedules', 'exams', 'finance'],
  };
  const preferredDockIds = (user && dockIdsByRole[user.role]) || ['dashboard', 'attendance', 'exams', 'communications'];
  const dockItems = preferredDockIds
    .map((id) => visibleNavItems.find((item) => item.id === id))
    .filter((x): x is NavItem => Boolean(x))
    .slice(0, 4);

  async function openNotificationsDrawer() {
    setNotifOpen(true);
    try {
      const res = await apiFetch<{ notifications: AppNotification[] }>('/api/notifications');
      setNotifications(res.notifications);
      await refreshNotificationsCount();
    } catch {
      // Ignore
    }
  }

  async function markOneRead(id: number) {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: 1 } : n)));
    await refreshNotificationsCount();
  }

  async function markAllRead() {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: 1 })));
    await refreshNotificationsCount();
  }

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [activeNav]);

  const schoolName =
    locale === 'ar'
      ? school?.schoolNameAr || 'مدرسة المتميزين الأهلية'
      : school?.schoolNameEn || 'Al Mumayizeen Private School';

  const currentNavLabel =
    visibleNavItems.find((i) => i.id === activeNav)?.[locale === 'ar' ? 'labelAr' : 'labelEn'] || '';

  const userInitial = (user?.fullName || 'ن').trim().charAt(0);

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex text-[#1A1C22] dark:text-slate-100">
      {/* Desktop Sidebar (lg+) */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-white/90 dark:bg-[#1A1C22]/95 backdrop-blur-md border-e border-slate-200/70 dark:border-slate-800 h-full">
        <div className="h-14 px-4 flex items-center gap-3 border-b border-slate-200/70 dark:border-slate-800 shrink-0">
          <img
            src={school?.logoUrl || '/src/assets/images/school_crest_logo_1797030465136.jpg'}
            alt={schoolName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold truncate text-[#1A1C22] dark:text-slate-100">{schoolName}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {locale === 'ar' ? 'نسيج مدارس' : 'NASEEJ Schools'}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1 no-scrollbar">
          {visibleNavItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[#F7F7F5] dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="truncate">{locale === 'ar' ? item.labelAr : item.labelEn}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2 shrink-0">
          <div className="px-3 py-2.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                {user?.fullName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user ? ROLE_LABELS[user.role][locale] : ''} · <span className="tabular-nums">{user?.phone}</span>
              </div>
            </div>
          </div>

          {pwa.canInstall && (
            <button
              type="button"
              onClick={() => void pwa.promptInstall()}
              className="w-full h-9 flex items-center justify-center px-3 rounded-full text-xs font-bold bg-[#161618] text-white dark:bg-white dark:text-[#161618] hover:opacity-90 transition-opacity"
            >
              <span>{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={logout}
            className="w-full h-9 flex items-center justify-center px-3 rounded-2xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-80 max-w-[85vw] bg-white dark:bg-[#1A1C22] h-full flex flex-col rounded-e-[28px] border-e border-slate-200/70 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-4 py-4 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={school?.logoUrl || '/src/assets/images/school_crest_logo_1797030465136.jpg'}
                  alt={schoolName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate text-[#1A1C22] dark:text-slate-100">{schoolName}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user?.fullName} · {user ? ROLE_LABELS[user.role][locale] : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-9 h-9 rounded-full bg-[#F7F7F5] dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300"
                aria-label="Close Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-3 bg-[#F7F7F5] dark:bg-[#111216] border-b border-slate-200/70 dark:border-slate-800 space-y-2">
              {user?.role === 'parent' && linkedChildren.length > 0 && (
                <select
                  value={selectedChildId ?? ''}
                  onChange={(e) => setSelectedChildId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold"
                  aria-label="Select Child"
                >
                  {linkedChildren.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.gradeNameAr})
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-2">
                {academicYears.length > 0 && (
                  <select
                    value={activeYearId}
                    onChange={(e) => setActiveYearId(Number(e.target.value))}
                    className="flex-1 h-10 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold tabular-nums"
                    aria-label="Academic Year"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name} {y.status === 'archived' ? (locale === 'ar' ? '(مؤرشفة)' : '(Archived)') : ''}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={toggleLocale}
                  className="h-10 px-3.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-xs font-semibold shrink-0"
                >
                  {locale === 'ar' ? 'EN' : 'AR'}
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1C22] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
                  aria-label="Toggle Theme"
                >
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1 no-scrollbar">
              {visibleNavItems.map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className={`w-full min-h-[44px] flex items-center px-4 py-2 rounded-2xl text-xs font-semibold transition-all ${
                      active
                        ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-[#F7F7F5] dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate">{locale === 'ar' ? item.labelAr : item.labelEn}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-slate-200/70 dark:border-slate-800 pb-safe space-y-2">
              {pwa.canInstall && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void pwa.promptInstall();
                  }}
                  className="w-full h-10 flex items-center justify-center rounded-full text-xs font-bold bg-[#161618] text-white dark:bg-white dark:text-[#161618]"
                >
                  <span>{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="w-full h-10 flex items-center justify-center rounded-full text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30"
              >
                <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/40 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Mobile-First Soft Header */}
        <header className="no-print shrink-0 z-30 h-14 px-4 sm:px-6 bg-white/80 dark:bg-[#1A1C22]/85 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#111216] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 shadow-xs"
              aria-label="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                {currentNavLabel}
              </div>
              <div className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {schoolName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'parent' && linkedChildren.length > 0 && (
              <select
                value={selectedChildId ?? ''}
                onChange={(e) => setSelectedChildId(Number(e.target.value))}
                className="hidden md:block h-9 px-3 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111216] text-xs font-semibold max-w-[165px]"
                aria-label="Select Child"
              >
                {linkedChildren.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.gradeNameAr})
                  </option>
                ))}
              </select>
            )}

            {academicYears.length > 0 && (
              <select
                value={activeYearId}
                onChange={(e) => setActiveYearId(Number(e.target.value))}
                className="hidden sm:block h-9 px-3 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111216] text-xs font-semibold tabular-nums"
                aria-label="Academic Year"
              >
                {academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.status === 'archived' ? (locale === 'ar' ? '(مؤرشفة)' : '(Archived)') : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={openNotificationsDrawer}
              className="relative w-10 h-10 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#111216] flex items-center justify-center text-slate-600 dark:text-slate-300 shadow-xs"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              className="hidden lg:flex h-9 items-center px-3.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111216] text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <span>{locale === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="hidden lg:flex w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111216] items-center justify-center text-slate-600 dark:text-slate-300"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold flex items-center justify-center shrink-0 shadow-xs"
              aria-label="Account Menu"
            >
              {userInitial}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 min-h-0 w-full px-3 sm:px-5 lg:px-6 pt-3 pb-20 lg:pb-4 flex flex-col overflow-y-auto lg:overflow-hidden">
          {!pwa.isOnline && (
            <div className="no-print shrink-0 mb-2.5 px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="font-semibold">
                {locale === 'ar'
                  ? 'وضع عدم الاتصال — يتم عرض آخر بيانات محفوظة محلياً (للقراءة فقط)'
                  : 'Offline Mode — Showing last saved local data (read-only)'}
              </div>
              {lastSyncAt && (
                <span className="text-[11px] opacity-80 tabular-nums">
                  {locale === 'ar' ? 'آخر مزامنة:' : 'Last sync:'}{' '}
                  {new Date(lastSyncAt).toLocaleString(locale === 'ar' ? 'ar-IQ' : 'en-US')}
                </span>
              )}
            </div>
          )}

          {pwa.needRefresh && (
            <div className="no-print shrink-0 mb-2.5 px-3.5 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="font-semibold">
                {locale === 'ar'
                  ? 'يتوفر تحديث جديد لتطبيق نسيج مدارس دون مسح بياناتك المحفوظة.'
                  : 'A new update is ready without erasing local offline data.'}
              </div>
              <button
                type="button"
                onClick={() => void pwa.applyAppUpdate()}
                className="h-8 px-3.5 rounded-full bg-[#161618] dark:bg-white dark:text-[#161618] text-white text-xs font-bold shrink-0"
              >
                {locale === 'ar' ? 'تحديث التطبيق' : 'Update App'}
              </button>
            </div>
          )}

          {pwa.canShowInstallBanner && (
            <div className="no-print shrink-0 mb-2.5 px-3.5 py-2.5 rounded-[20px] bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1A1C22] dark:text-slate-100 truncate">
                  {locale === 'ar' ? 'تثبيت تطبيق نسيج مدارس' : 'Install NASEEJ Schools App'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {locale === 'ar'
                    ? 'تشغيل مباشر من الشاشة الرئيسية وحفظ البيانات للعمل دون إنترنت'
                    : 'Launch directly from home screen with offline data access'}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {pwa.isOnline && syncBusy && (
                  <span className="text-[11px] text-slate-400">{locale === 'ar' ? 'جاري المزامنة...' : 'Syncing...'}</span>
                )}
                <button
                  type="button"
                  onClick={() => void pwa.promptInstall()}
                  className="h-8 px-3.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold"
                >
                  <span>{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
                </button>
                <button
                  type="button"
                  onClick={pwa.dismissInstallBanner}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
                  aria-label="Dismiss Install Banner"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {user &&
            !hasPermission(user.role, 'school.manage_settings') &&
            academicYears.find((y) => y.id === activeYearId)?.status === 'archived' && (
              <div className="shrink-0 mb-2.5 px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
                {locale === 'ar'
                  ? 'أنت تستعرض حالياً أرشيف سنة دراسية سابقة.'
                  : 'You are currently viewing an archived academic year.'}
              </div>
            )}

          {children}
        </main>
      </div>

      {/* Floating Pill Mobile Bottom Navigation Dock */}
      {!isShortLandscape && (
        <nav
          aria-label="Mobile Navigation"
          className="no-print lg:hidden fixed bottom-2.5 inset-x-3 z-40 max-w-md mx-auto bg-white/95 dark:bg-[#1A1C22]/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-full p-1 shadow-xl flex items-center justify-between gap-1"
        >
          {dockItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`min-h-[42px] px-3 py-1.5 rounded-full flex items-center justify-center gap-1.5 text-xs transition-all ${
                  active
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] font-bold shadow-xs px-3.5'
                    : 'flex-1 text-slate-500 dark:text-slate-400 hover:text-[#1A1C22] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className={`truncate max-w-[68px] ${active ? 'inline' : 'hidden sm:inline'}`}>
                  {locale === 'ar' ? item.shortAr : item.shortEn}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="min-h-[42px] px-3 py-1.5 rounded-full flex items-center justify-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-[#1A1C22] dark:hover:text-white"
            aria-label={locale === 'ar' ? 'كل الأقسام' : 'More'}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{locale === 'ar' ? 'الأقسام' : 'More'}</span>
          </button>
        </nav>
      )}

      {/* Notification Center Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/45 backdrop-blur-xs">
          <div className="w-full sm:max-w-md bg-white dark:bg-[#1A1C22] h-[85vh] sm:h-full rounded-t-[28px] sm:rounded-none sm:rounded-s-[28px] border-t sm:border-t-0 sm:border-s border-slate-200/70 dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
              <div className="font-bold text-sm text-[#1A1C22] dark:text-slate-100">
                {locale === 'ar' ? 'مركز الإشعارات' : 'Notification Center'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-semibold text-teal-800 dark:text-teal-400 hover:bg-[#F7F7F5] dark:hover:bg-slate-800 px-3 py-1.5 rounded-full"
                >
                  <span>{locale === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all read'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#F7F7F5] dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 pb-safe">
              {notifications.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  {locale === 'ar' ? 'لا توجد إشعارات حتى الآن' : 'No notifications yet'}
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => !n.isRead && markOneRead(n.id)}
                    className={`w-full text-start p-4 transition-colors ${
                      n.isRead
                        ? 'bg-white dark:bg-[#1A1C22]'
                        : 'bg-teal-50/60 dark:bg-teal-950/30 hover:bg-teal-50 dark:hover:bg-teal-950/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1A1C22] dark:text-slate-100">{n.title}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {n.createdAt.slice(0, 16)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{n.body}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
