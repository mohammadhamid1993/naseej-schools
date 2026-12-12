import type { UserRole } from './types';

export type Permission =
  | 'dashboard.view_executive'
  | 'school.manage_settings'
  | 'school.manage_years_archive'
  | 'academics.manage_structure'
  | 'students.view_all'
  | 'students.manage'
  | 'parents.manage'
  | 'staff.view'
  | 'staff.manage'
  | 'leaves.manage'
  | 'attendance.mark'
  | 'attendance.edit_any'
  | 'attendance.view_reports'
  | 'grades.enter'
  | 'grades.approve'
  | 'grades.view_own_or_children'
  | 'homework.manage'
  | 'homework.view'
  | 'schedules.manage'
  | 'schedules.view'
  | 'behavior.manage'
  | 'behavior.view_own_or_children'
  | 'finance.manage'
  | 'finance.view_reports'
  | 'finance.view_own_or_children'
  | 'communications.post_announcement'
  | 'communications.send_admin_message'
  | 'documents.issue_official'
  | 'excel.import_export'
  | 'search.global'
  | 'users.manage_accounts'
  | 'password_reset.handle'
  | 'audit.view'
  | 'backup.manage';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  principal: [
    'dashboard.view_executive',
    'school.manage_settings',
    'school.manage_years_archive',
    'academics.manage_structure',
    'students.view_all',
    'students.manage',
    'parents.manage',
    'staff.view',
    'staff.manage',
    'leaves.manage',
    'attendance.mark',
    'attendance.edit_any',
    'attendance.view_reports',
    'grades.enter',
    'grades.approve',
    'homework.manage',
    'homework.view',
    'schedules.manage',
    'schedules.view',
    'behavior.manage',
    'finance.manage',
    'finance.view_reports',
    'communications.post_announcement',
    'communications.send_admin_message',
    'documents.issue_official',
    'excel.import_export',
    'search.global',
    'users.manage_accounts',
    'password_reset.handle',
    'audit.view',
    'backup.manage',
  ],
  vice_admin: [
    'dashboard.view_executive',
    'academics.manage_structure',
    'students.view_all',
    'students.manage',
    'parents.manage',
    'staff.view',
    'staff.manage',
    'leaves.manage',
    'attendance.mark',
    'attendance.edit_any',
    'attendance.view_reports',
    'grades.enter',
    'homework.manage',
    'homework.view',
    'schedules.manage',
    'schedules.view',
    'behavior.manage',
    'communications.post_announcement',
    'communications.send_admin_message',
    'documents.issue_official',
    'excel.import_export',
    'search.global',
    'users.manage_accounts',
    'password_reset.handle',
  ],
  accountant: [
    'students.view_all',
    'staff.view',
    'finance.manage',
    'finance.view_reports',
    'documents.issue_official',
    'excel.import_export',
    'search.global',
    'communications.send_admin_message',
    'users.manage_accounts',
    'password_reset.handle',
  ],
  teacher: [
    'attendance.mark',
    'attendance.view_reports',
    'grades.enter',
    'homework.manage',
    'homework.view',
    'schedules.view',
    'behavior.manage',
    'search.global',
  ],
  student: [
    'grades.view_own_or_children',
    'homework.view',
    'schedules.view',
    'behavior.view_own_or_children',
  ],
  parent: [
    'grades.view_own_or_children',
    'homework.view',
    'schedules.view',
    'behavior.view_own_or_children',
    'finance.view_own_or_children',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function hasAnyPermission(role: UserRole, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p));
}
