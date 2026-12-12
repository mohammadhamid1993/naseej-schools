import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCheck,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Shield,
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
  bubbleClass: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    labelAr: 'الرئيسية',
    labelEn: 'Home',
    shortAr: 'الرئيسية',
    shortEn: 'Home',
    icon: Home,
    bubbleClass: 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    id: 'school_structure',
    labelAr: 'الهيكل الدراسي والسنوات',
    labelEn: 'Structure & Years',
    shortAr: 'الهيكل',
    shortEn: 'Structure',
    icon: Building2,
    requiredAny: ['academics.manage_structure', 'school.manage_years_archive'],
    bubbleClass: 'bg-[#E7F3FA] text-[#1D5E8C] dark:bg-sky-950/60 dark:text-sky-300',
  },
  {
    id: 'students',
    labelAr: 'الطلاب',
    labelEn: 'Students',
    shortAr: 'الطلاب',
    shortEn: 'Students',
    icon: GraduationCap,
    requiredAny: ['students.view_all', 'students.manage'],
    bubbleClass: 'bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300',
  },
  {
    id: 'parents',
    labelAr: 'أولياء الأمور',
    labelEn: 'Parents',
    shortAr: 'الأهالي',
    shortEn: 'Parents',
    icon: Users,
    requiredAny: ['parents.manage'],
    bubbleClass: 'bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300',
  },
  {
    id: 'staff',
    labelAr: 'المدرسون والموظفون',
    labelEn: 'Staff & Leaves',
    shortAr: 'الكادر',
    shortEn: 'Staff',
    icon: Briefcase,
    requiredAny: ['staff.view', 'staff.manage'],
    bubbleClass: 'bg-[#FBF1DF] text-[#9A5D12] dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    id: 'attendance',
    labelAr: 'الحضور والغياب',
    labelEn: 'Attendance',
    shortAr: 'الحضور',
    shortEn: 'Attend',
    icon: UserCheck,
    bubbleClass: 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    id: 'exams',
    labelAr: 'الامتحانات والدرجات',
    labelEn: 'Exams & Grades',
    shortAr: 'الدرجات',
    shortEn: 'Grades',
    icon: Award,
    bubbleClass: 'bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300',
  },
  {
    id: 'homework',
    labelAr: 'الواجبات المدرسية',
    labelEn: 'Homework',
    shortAr: 'الواجبات',
    shortEn: 'Tasks',
    icon: BookOpen,
    bubbleClass: 'bg-[#E7F3FA] text-[#1D5E8C] dark:bg-sky-950/60 dark:text-sky-300',
  },
  {
    id: 'schedules',
    labelAr: 'الجداول والامتحانات',
    labelEn: 'Timetables',
    shortAr: 'الجداول',
    shortEn: 'Schedule',
    icon: Calendar,
    bubbleClass: 'bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300',
  },
  {
    id: 'behavior',
    labelAr: 'السلوك والانضباط',
    labelEn: 'Behavior',
    shortAr: 'السلوك',
    shortEn: 'Behavior',
    icon: ClipboardCheck,
    bubbleClass: 'bg-[#FBF1DF] text-[#9A5D12] dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    id: 'finance',
    labelAr: 'الإدارة المالية',
    labelEn: 'Finance',
    shortAr: 'المالية',
    shortEn: 'Finance',
    icon: Wallet,
    requiredAny: ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children'],
    bubbleClass: 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    id: 'communications',
    labelAr: 'الإعلانات والرسائل',
    labelEn: 'Communications',
    shortAr: 'التواصل',
    shortEn: 'Messages',
    icon: MessageSquare,
    bubbleClass: 'bg-[#E7F3FA] text-[#1D5E8C] dark:bg-sky-950/60 dark:text-sky-300',
  },
  {
    id: 'documents',
    labelAr: 'المستندات والطباعة',
    labelEn: 'Official PDFs',
    shortAr: 'الوثائق',
    shortEn: 'PDFs',
    icon: FileText,
    requiredAny: ['documents.issue_official'],
    bubbleClass: 'bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300',
  },
  {
    id: 'reports_excel',
    labelAr: 'التقارير وExcel',
    labelEn: 'Reports & Excel',
    shortAr: 'التقارير',
    shortEn: 'Reports',
    icon: FileSpreadsheet,
    requiredAny: ['excel.import_export', 'finance.view_reports', 'attendance.view_reports'],
    bubbleClass: 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    id: 'search',
    labelAr: 'البحث الشامل',
    labelEn: 'Global Search',
    shortAr: 'البحث',
    shortEn: 'Search',
    icon: Search,
    requiredAny: ['search.global'],
    bubbleClass: 'bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300',
  },
  {
    id: 'security_admin',
    labelAr: 'الحسابات والأمان والنسخ',
    labelEn: 'Security & Backups',
    shortAr: 'الأمان',
    shortEn: 'Security',
    icon: Shield,
    requiredAny: ['users.manage_accounts', 'password_reset.handle', 'audit.view', 'backup.manage'],
    bubbleClass: 'bg-[#FBF1DF] text-[#9A5D12] dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    id: 'settings',
    labelAr: 'إعدادات المدرسة',
    labelEn: 'School Settings',
    shortAr: 'الإعدادات',
    shortEn: 'Settings',
    icon: Settings,
    requiredAny: ['school.manage_settings'],
    bubbleClass: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200',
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

  // Select 4 primary role-smart bottom dock items on phone viewports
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
    <div className="min-h-screen flex text-[#161618] dark:text-zinc-100">
      {/* Desktop / Wide-Tablet Floating Rounded Sidebar (Auto-shown at lg+) */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-white/95 dark:bg-[#1A1C22]/95 backdrop-blur-md border border-black/[0.05] dark:border-white/[0.07] rounded-[28px] my-3 ms-3 h-[calc(100vh-1.5rem)] sticky top-3 overflow-hidden shadow-xs">
        <div className="h-18 px-4 flex items-center gap-3 border-b border-black/[0.05] dark:border-white/[0.07]">
          <img
            src={school?.logoUrl || '/src/assets/images/school_crest_logo_1797030465136.jpg'}
            alt={schoolName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-black/10 dark:border-white/10 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold truncate text-[#161618] dark:text-white">{schoolName}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {locale === 'ar' ? 'نسيج مدارس' : 'NASEEJ Schools'}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1 no-scrollbar">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 ${
                  active
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-[#F3F3F0] dark:hover:bg-white/[0.05]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    active ? 'bg-white/15 dark:bg-black/10 text-current' : item.bubbleClass
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">{locale === 'ar' ? item.labelAr : item.labelEn}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-black/[0.05] dark:border-white/[0.07] space-y-2">
          <div className="px-3 py-2.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{user?.fullName}</div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {user ? ROLE_LABELS[user.role][locale] : ''} · <span className="tabular-nums">{user?.phone}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full h-10 flex items-center justify-center gap-2 px-3 rounded-full text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-[#FBE8F3] dark:hover:bg-rose-950/40 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Full Slide-Over Sheet Drawer (All Sections + Controls) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-80 max-w-[88vw] bg-white dark:bg-[#1A1C22] h-full flex flex-col border-e border-black/[0.06] dark:border-white/[0.08] rounded-e-[32px] overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 flex items-center justify-between border-b border-black/[0.05] dark:border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={school?.logoUrl || '/src/assets/images/school_crest_logo_1797030465136.jpg'}
                  alt={schoolName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-black/10 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{schoolName}</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {user?.fullName} · {user ? ROLE_LABELS[user.role][locale] : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0"
                aria-label="Close Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Phone Controls inside Drawer (Year, Child, Language, Theme) */}
            <div className="px-4 py-3 bg-[#F7F7F5] dark:bg-[#111216] border-b border-black/[0.05] dark:border-white/[0.07] space-y-2">
              {user?.role === 'parent' && linkedChildren.length > 0 && (
                <select
                  value={selectedChildId ?? ''}
                  onChange={(e) => setSelectedChildId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1C22] text-xs font-semibold"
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
                    className="flex-1 h-10 px-3 rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1C22] text-xs font-semibold tabular-nums"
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
                  className="h-10 px-3 rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1C22] text-xs font-semibold flex items-center gap-1 shrink-0"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{locale === 'ar' ? 'EN' : 'AR'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-10 h-10 rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1C22] flex items-center justify-center shrink-0"
                  aria-label="Toggle Theme"
                >
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1 no-scrollbar">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-full text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618]'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-[#F3F3F0] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/15 dark:bg-black/10 text-current' : item.bubbleClass
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="truncate">{locale === 'ar' ? item.labelAr : item.labelEn}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-black/[0.05] dark:border-white/[0.07] pb-safe">
              <button
                type="button"
                onClick={logout}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-full text-xs font-semibold text-rose-700 dark:text-rose-400 bg-[#FBE8F3] dark:bg-rose-950/40"
              >
                <LogOut className="w-4 h-4" />
                <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/45 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Top App Bar (Phone Circle Actions <-> Desktop Controls) */}
        <header className="no-print sticky top-0 z-30 h-14 lg:h-16 px-4 sm:px-6 bg-[#F7F7F5]/85 dark:bg-[#111216]/85 backdrop-blur-md flex items-center justify-between gap-3">
          {/* Start Zone: Mobile Menu Circle + Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-full bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/10 shadow-2xs flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              aria-label="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[15px] lg:text-base font-bold text-[#161618] dark:text-white truncate">
                {currentNavLabel}
              </div>
              <div className="hidden lg:block text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {schoolName}
              </div>
            </div>
          </div>

          {/* End Zone: Desktop Inline Selectors + Compact Notification & Profile Circles */}
          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'parent' && linkedChildren.length > 0 && (
              <select
                value={selectedChildId ?? ''}
                onChange={(e) => setSelectedChildId(Number(e.target.value))}
                className="hidden md:block h-10 px-3 rounded-full border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1C22] text-xs font-semibold max-w-[165px]"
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
                className="hidden sm:block h-10 px-3 rounded-full border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1C22] text-xs font-semibold tabular-nums"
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
              className="relative w-10 h-10 rounded-full bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/10 shadow-2xs flex items-center justify-center hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#161618] dark:bg-rose-500 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              className="hidden lg:flex h-10 items-center gap-1.5 px-3.5 rounded-full bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/10 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{locale === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="hidden lg:flex w-10 h-10 rounded-full bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/10 items-center justify-center hover:bg-zinc-50 dark:hover:bg-zinc-800"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-full bg-[#161618] dark:bg-white text-white dark:text-[#161618] text-xs font-bold flex items-center justify-center shrink-0"
              aria-label="Account Menu"
            >
              {userInitial}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-2 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {user &&
            !hasPermission(user.role, 'school.manage_settings') &&
            academicYears.find((y) => y.id === activeYearId)?.status === 'archived' && (
              <div className="mb-4 p-3.5 rounded-2xl bg-[#FBF1DF] dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                {locale === 'ar'
                  ? 'أنت تستعرض حالياً أرشيف سنة دراسية سابقة.'
                  : 'You are currently viewing an archived academic year.'}
              </div>
            )}
          {children}
        </main>
      </div>

      {/* Phone Floating Pill Bottom Navigation Dock (Hidden on Desktop lg+ and on ultra-short landscape phones) */}
      {!isShortLandscape && (
        <nav
          aria-label="Mobile Navigation"
          className="no-print lg:hidden fixed bottom-2.5 inset-x-3 z-40 max-w-md mx-auto h-[56px] rounded-full bg-white/95 dark:bg-[#1A1C22]/95 backdrop-blur-md border border-black/[0.06] dark:border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.09)] px-1.5 flex items-center justify-between gap-1"
        >
          {dockItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`h-11 rounded-full flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#161618] text-white dark:bg-white dark:text-[#161618] px-3.5 font-semibold text-xs shadow-xs'
                    : 'flex-1 text-zinc-500 dark:text-zinc-400 hover:text-[#161618] dark:hover:text-white px-2'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {active && <span>{locale === 'ar' ? item.shortAr : item.shortEn}</span>}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="h-11 px-3 rounded-full flex items-center justify-center gap-1.5 text-zinc-500 dark:text-zinc-400 hover:text-[#161618] dark:hover:text-white shrink-0"
            aria-label={locale === 'ar' ? 'كل الأقسام' : 'More'}
          >
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>
        </nav>
      )}

      {/* Notification Center Drawer (Mobile Bottom-Sheet -> Desktop Side Drawer) */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/45 backdrop-blur-xs">
          <div className="w-full sm:max-w-md bg-white dark:bg-[#1A1C22] h-[85vh] sm:h-full rounded-t-[30px] sm:rounded-none sm:rounded-s-[28px] border-t sm:border-t-0 sm:border-s border-black/[0.06] dark:border-white/[0.08] flex flex-col overflow-hidden shadow-2xl">
            <div className="sm:hidden pt-2.5 flex justify-center shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" aria-hidden="true" />
            </div>
            <div className="px-5 py-4 border-b border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between">
              <div className="font-bold text-sm">
                {locale === 'ar' ? 'مركز الإشعارات' : 'Notification Center'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-semibold text-[#161618] dark:text-white hover:underline flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F4F4F6] dark:bg-zinc-800"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{locale === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all read'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.07] pb-safe">
              {notifications.length === 0 ? (
                <div className="p-10 text-center text-sm text-zinc-500">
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
                        : 'bg-[#E7F3E2]/40 dark:bg-emerald-950/25 hover:bg-[#E7F3E2]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#161618] dark:text-white">{n.title}</span>
                      <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                        {n.createdAt.slice(0, 16)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{n.body}</p>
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
