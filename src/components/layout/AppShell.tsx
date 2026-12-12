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
  LayoutDashboard,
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
  icon: React.ComponentType<{ className?: string }>;
  requiredAny?: Permission[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: LayoutDashboard },
  {
    id: 'school_structure',
    labelAr: 'الهيكل الدراسي والسنوات',
    labelEn: 'Structure & Years',
    icon: Building2,
    requiredAny: ['academics.manage_structure', 'school.manage_years_archive'],
  },
  {
    id: 'students',
    labelAr: 'الطلاب',
    labelEn: 'Students',
    icon: GraduationCap,
    requiredAny: ['students.view_all', 'students.manage'],
  },
  {
    id: 'parents',
    labelAr: 'أولياء الأمور',
    labelEn: 'Parents',
    icon: Users,
    requiredAny: ['parents.manage'],
  },
  {
    id: 'staff',
    labelAr: 'المدرسون والموظفون',
    labelEn: 'Staff & Leaves',
    icon: Briefcase,
    requiredAny: ['staff.view', 'staff.manage'],
  },
  {
    id: 'attendance',
    labelAr: 'الحضور والغياب',
    labelEn: 'Attendance',
    icon: UserCheck,
  },
  {
    id: 'exams',
    labelAr: 'الامتحانات والدرجات',
    labelEn: 'Exams & Grades',
    icon: Award,
  },
  {
    id: 'homework',
    labelAr: 'الواجبات المدرسية',
    labelEn: 'Homework',
    icon: BookOpen,
  },
  {
    id: 'schedules',
    labelAr: 'الجداول والامتحانات',
    labelEn: 'Timetables',
    icon: Calendar,
  },
  {
    id: 'behavior',
    labelAr: 'السلوك والانضباط',
    labelEn: 'Behavior',
    icon: ClipboardCheck,
  },
  {
    id: 'finance',
    labelAr: 'الإدارة المالية',
    labelEn: 'Finance',
    icon: Wallet,
    requiredAny: ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children'],
  },
  {
    id: 'communications',
    labelAr: 'الإعلانات والرسائل',
    labelEn: 'Communications',
    icon: MessageSquare,
  },
  {
    id: 'documents',
    labelAr: 'المستندات والطباعة',
    labelEn: 'Official PDFs',
    icon: FileText,
    requiredAny: ['documents.issue_official'],
  },
  {
    id: 'reports_excel',
    labelAr: 'التقارير وExcel',
    labelEn: 'Reports & Excel',
    icon: FileSpreadsheet,
    requiredAny: ['excel.import_export', 'finance.view_reports', 'attendance.view_reports'],
  },
  {
    id: 'search',
    labelAr: 'البحث الشامل',
    labelEn: 'Global Search',
    icon: Search,
    requiredAny: ['search.global'],
  },
  {
    id: 'security_admin',
    labelAr: 'الحسابات والأمان والنسخ',
    labelEn: 'Security & Backups',
    icon: Shield,
    requiredAny: ['users.manage_accounts', 'password_reset.handle', 'audit.view', 'backup.manage'],
  },
  {
    id: 'settings',
    labelAr: 'إعدادات المدرسة',
    labelEn: 'School Settings',
    icon: Settings,
    requiredAny: ['school.manage_settings'],
  },
];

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

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!user) return false;
    if (!item.requiredAny) return true;
    return hasAnyPermission(user.role, item.requiredAny);
  });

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

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800">
          <img
            src={school?.logoUrl || '/src/assets/images/school_crest_logo_1797030465136.jpg'}
            alt={schoolName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold truncate text-slate-900 dark:text-slate-100">{schoolName}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {locale === 'ar' ? 'نسيج مدارس' : 'NASEEJ Schools'}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-teal-800 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{locale === 'ar' ? item.labelAr : item.labelEn}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold truncate">{user?.fullName}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {user ? ROLE_LABELS[user.role][locale] : ''} · <span className="tabular-nums">{user?.phone}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-e border-slate-200 dark:border-slate-800">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold truncate">{schoolName}</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-teal-800 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{locale === 'ar' ? item.labelAr : item.labelEn}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30"
              >
                <LogOut className="w-4 h-4" />
                <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Clean 3-Zone Contract) */}
        <header className="no-print h-16 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              aria-label="Open Navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
              {currentNavLabel}
            </div>
          </div>

          {/* Academic Year & Parent Child Switcher */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user?.role === 'parent' && linkedChildren.length > 0 && (
              <select
                value={selectedChildId ?? ''}
                onChange={(e) => setSelectedChildId(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium max-w-[160px]"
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
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium tabular-nums"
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
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{locale === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {user && !hasPermission(user.role, 'school.manage_settings') && academicYears.find((y) => y.id === activeYearId)?.status === 'archived' && (
            <div className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              {locale === 'ar'
                ? 'أنت تستعرض حالياً أرشيف سنة دراسية سابقة.'
                : 'You are currently viewing an archived academic year.'}
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Notification Center Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full border-s border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="font-semibold text-sm">
                {locale === 'ar' ? 'مركز الإشعارات' : 'Notification Center'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs text-teal-800 dark:text-teal-400 hover:underline flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{locale === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all read'}</span>
                </button>
                <button type="button" onClick={() => setNotifOpen(false)} className="p-1.5">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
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
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-teal-50/60 dark:bg-teal-950/30 hover:bg-teal-50 dark:hover:bg-teal-950/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {n.title}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {n.createdAt.slice(0, 16)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {n.body}
                    </p>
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
