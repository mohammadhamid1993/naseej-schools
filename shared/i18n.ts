import type { Locale, UserRole } from './types';

export const ROLE_LABELS: Record<UserRole, { ar: string; en: string }> = {
  principal: { ar: 'مدير المدرسة', en: 'School Principal' },
  vice_admin: { ar: 'المعاون الإداري', en: 'Vice Administrator' },
  accountant: { ar: 'المحاسب', en: 'Accountant' },
  teacher: { ar: 'المدرس', en: 'Teacher' },
  student: { ar: 'الطالب', en: 'Student' },
  parent: { ar: 'ولي الأمر', en: 'Parent' },
};

export const STAGE_LABELS = {
  primary: { ar: 'المرحلة الابتدائية', en: 'Primary Stage' },
  intermediate: { ar: 'المرحلة المتوسطة', en: 'Intermediate Stage' },
  preparatory: { ar: 'المرحلة الإعدادية', en: 'Preparatory Stage' },
};

export const DAYS_OF_WEEK = [
  { value: 0, ar: 'الأحد', en: 'Sunday' },
  { value: 1, ar: 'الإثنين', en: 'Monday' },
  { value: 2, ar: 'الثلاثاء', en: 'Tuesday' },
  { value: 3, ar: 'الأربعاء', en: 'Wednesday' },
  { value: 4, ar: 'الخميس', en: 'Thursday' },
];

export const ATTENDANCE_STATUS_LABELS: Record<'present' | 'absent' | 'late', { ar: string; en: string }> = {
  present: { ar: 'حاضر', en: 'Present' },
  absent: { ar: 'غائب', en: 'Absent' },
  late: { ar: 'متأخر', en: 'Late' },
};

export const UI_TEXT = {
  ar: {
    brand: 'نسيج مدارس',
    brandEn: 'NASEEJ Schools',
    defaultSchool: 'مدرسة المتميزين الأهلية',
    loginTitle: 'تسجيل الدخول إلى النظام المدرسي',
    phoneLabel: 'رقم الهاتف',
    passwordLabel: 'كلمة المرور',
    signIn: 'دخول',
    signOut: 'تسجيل الخروج',
    forgotPassword: 'طلب تجديد كلمة المرور',
    dashboard: 'لوحة التحكم',
    schoolStructure: 'الهيكل الدراسي والسنوات',
    students: 'الطلاب',
    parents: 'أولياء الأمور',
    staff: 'المدرسون والموظفون',
    attendance: 'الحضور والغياب',
    exams: 'الامتحانات والدرجات',
    homework: 'الواجبات المدرسية',
    schedules: 'الجداول والامتحانات',
    behavior: 'السلوك والانضباط',
    finance: 'الإدارة المالية',
    communications: 'التواصل والإعلانات',
    documents: 'المستندات والطباعة',
    reports: 'التقارير وExcel',
    search: 'البحث الشامل',
    securityAdmin: 'الحسابات والأمان والنسخ',
    settings: 'إعدادات المدرسة',
    notifications: 'مركز الإشعارات',
    noData: 'لا توجد بيانات مسجلة حتى الآن',
    loading: 'جاري تحميل البيانات...',
    save: 'حفظ',
    cancel: 'إلغاء',
    print: 'طباعة / تصدير PDF',
    exportExcel: 'تصدير Excel',
    importExcel: 'استيراد Excel',
    iqd: 'د.ع',
  },
  en: {
    brand: 'NASEEJ Schools',
    brandEn: 'نسيج مدارس',
    defaultSchool: 'Al Mumayizeen Private School',
    loginTitle: 'Sign in to School Portal',
    phoneLabel: 'Phone Number',
    passwordLabel: 'Password',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    forgotPassword: 'Request Password Reset',
    dashboard: 'Dashboard',
    schoolStructure: 'Structure & Academic Years',
    students: 'Students',
    parents: 'Parents',
    staff: 'Teachers & Staff',
    attendance: 'Attendance',
    exams: 'Exams & Grades',
    homework: 'Homework',
    schedules: 'Timetables & Exams',
    behavior: 'Behavior & Discipline',
    finance: 'Finance & Accounting',
    communications: 'Communications',
    documents: 'Official Documents',
    reports: 'Reports & Excel',
    search: 'Global Search',
    securityAdmin: 'Accounts, Audit & Backups',
    settings: 'School Settings',
    notifications: 'Notifications',
    noData: 'No records found yet',
    loading: 'Loading data...',
    save: 'Save',
    cancel: 'Cancel',
    print: 'Print / Export PDF',
    exportExcel: 'Export Excel',
    importExcel: 'Import Excel',
    iqd: 'IQD',
  },
} as const;

export function t(locale: Locale, key: keyof typeof UI_TEXT.ar): string {
  return UI_TEXT[locale][key];
}
