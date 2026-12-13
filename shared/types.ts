export type UserRole =
  | 'principal'
  | 'vice_admin'
  | 'accountant'
  | 'teacher'
  | 'student'
  | 'parent';

export type Locale = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';

export interface SchoolConfig {
  id: number;
  schoolNameAr: string;
  schoolNameEn: string;
  instanceCode: string;
  principalName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  logoUrl: string;
  stampUrl: string;
  signatureText: string;
  currency: string;
  passingScoreDefault: number;
  maxScoreDefault: number;
  updatedAt: string;
}

export interface AcademicYear {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'archived' | 'upcoming';
  createdAt: string;
}

export interface Stage {
  id: number;
  nameAr: string;
  nameEn: string;
  code: 'primary' | 'intermediate' | 'preparatory';
  sortOrder: number;
  isActive: number;
}

export interface GradeLevel {
  id: number;
  stageId: number;
  stageNameAr?: string;
  stageNameEn?: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: number;
}

export interface Section {
  id: number;
  gradeId: number;
  academicYearId: number;
  name: string;
  roomName: string;
  capacity: number;
  gradeNameAr?: string;
  stageNameAr?: string;
}

export interface Subject {
  id: number;
  gradeId: number;
  nameAr: string;
  nameEn: string;
  maxScore: number;
  passingScore: number;
  isActive: number;
  gradeNameAr?: string;
}

export interface AuthUser {
  id: number;
  phone: string;
  fullName: string;
  role: UserRole;
  isActive: number;
  mustChangePassword: number;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface Student {
  id: number;
  userId?: number | null;
  schoolCode: string;
  fullName: string;
  gender: 'male' | 'female';
  birthDate: string;
  phone?: string;
  address: string;
  photoUrl?: string | null;
  bloodGroup?: string;
  healthStatus: string;
  allergies: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  status: 'active' | 'transferred' | 'graduated' | 'suspended';
  academicYearId: number;
  stageId: number;
  gradeId: number;
  sectionId: number;
  gradeNameAr?: string;
  sectionName?: string;
  stageNameAr?: string;
  parentNames?: string;
  parentPhones?: string;
}

export interface ParentChildLink {
  parentId: number;
  parentName: string;
  parentPhone: string;
  studentId: number;
  studentName: string;
  schoolCode: string;
  relationship: string;
  gradeNameAr?: string;
  sectionName?: string;
}

export interface StaffProfile {
  id: number;
  userId?: number | null;
  fullName: string;
  phone: string;
  nationalId?: string;
  address?: string;
  jobTitle: string;
  staffType: 'teacher' | 'admin_staff' | 'service_staff';
  specialty?: string;
  baseSalary: number;
  status: 'active' | 'on_leave' | 'inactive';
  hireDate: string;
}

export interface StaffLeave {
  id: number;
  staffId: number;
  staffName?: string;
  leaveType: 'annual' | 'sick' | 'emergency' | 'unpaid';
  startDate: string;
  endDate: string;
  daysCount: number;
  notes: string;
  recordedBy: number;
  recordedByName?: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  studentName?: string;
  schoolCode?: string;
  academicYearId: number;
  sectionId: number;
  subjectId?: number | null;
  periodNumber?: number | null;
  attendanceDate: string;
  status: 'present' | 'absent' | 'late';
  notes: string;
  recordedBy: number;
  recordedByName?: string;
  updatedAt: string;
}

export interface ExamType {
  id: number;
  academicYearId: number;
  stageId?: number | null;
  nameAr: string;
  nameEn: string;
  category: 'monthly' | 'midyear' | 'final' | 'custom';
  weightPercent: number;
  maxScore: number;
  isPublished: number;
}

export interface StudentGrade {
  id: number;
  studentId: number;
  studentName?: string;
  schoolCode?: string;
  academicYearId: number;
  subjectId: number;
  subjectNameAr?: string;
  examTypeId: number;
  examNameAr?: string;
  score: number;
  maxScore: number;
  passingScore: number;
  isApproved: number;
  approvedBy?: number | null;
  recordedBy: number;
  notes?: string;
  updatedAt: string;
}

export interface Homework {
  id: number;
  academicYearId: number;
  sectionId: number;
  subjectId: number;
  teacherId: number;
  title: string;
  details: string;
  dueDate: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  sectionName?: string;
  gradeNameAr?: string;
  subjectNameAr?: string;
  teacherName?: string;
  createdAt: string;
}

export interface TimetableSlot {
  id: number;
  academicYearId: number;
  sectionId: number;
  subjectId: number;
  teacherUserId: number;
  dayOfWeek: number; // 0 = Sunday .. 4 = Thursday (Iraqi school week)
  periodNumber: number;
  startTime: string;
  endTime: string;
  roomName: string;
  sectionName?: string;
  gradeNameAr?: string;
  subjectNameAr?: string;
  teacherName?: string;
}

export interface ExamScheduleSlot {
  id: number;
  academicYearId: number;
  stageId: number;
  gradeId: number;
  sectionId?: number | null;
  subjectId: number;
  examTypeId: number;
  examDate: string;
  startTime: string;
  endTime: string;
  isPublished: number;
  gradeNameAr?: string;
  sectionName?: string;
  subjectNameAr?: string;
  examNameAr?: string;
}

export interface BehaviorRecord {
  id: number;
  studentId: number;
  studentName?: string;
  schoolCode?: string;
  academicYearId: number;
  recordType: 'violation' | 'warning' | 'admin_note';
  title: string;
  description: string;
  actionTaken: string;
  incidentDate: string;
  notifyParent: number;
  recordedBy: number;
  recordedByName?: string;
  createdAt: string;
}

export interface TuitionPlan {
  id: number;
  studentId: number;
  studentName?: string;
  schoolCode?: string;
  academicYearId: number;
  totalAmount: number;
  discountAmount: number;
  discountReason: string;
  netAmount: number;
  paidAmount: number;
  remainingAmount: number;
  notes: string;
}

export interface FinancialLedgerEntry {
  id: number;
  academicYearId: number;
  entryType: 'tuition_payment' | 'other_revenue' | 'expense' | 'salary_payment' | 'reversal';
  direction: 'in' | 'out';
  category: string;
  amount: number;
  studentId?: number | null;
  studentName?: string;
  staffId?: number | null;
  staffName?: string;
  beneficiary: string;
  receiptNumber?: string | null;
  description: string;
  entryDate: string;
  status: 'approved' | 'reversed';
  reversedEntryId?: number | null;
  reversalReason?: string | null;
  createdBy: number;
  createdByName?: string;
  createdAt: string;
}

export interface SalaryRecord {
  id: number;
  staffId: number;
  staffName?: string;
  jobTitle?: string;
  academicYearId: number;
  salaryMonth: string; // YYYY-MM
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  notes: string;
}

export interface Announcement {
  id: number;
  academicYearId: number;
  title: string;
  body: string;
  targetRole?: UserRole | 'all';
  targetStageId?: number | null;
  targetGradeId?: number | null;
  targetSectionId?: number | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  createdBy: number;
  createdByName?: string;
  createdAt: string;
  readCount?: number;
  targetCount?: number;
  isReadByMe?: number;
}

export interface AdminMessage {
  id: number;
  senderId: number;
  senderName?: string;
  recipientUserId: number;
  recipientName?: string;
  subject: string;
  body: string;
  isRead: number;
  createdAt: string;
}

export interface AppNotification {
  id: number;
  userId: number;
  category:
    | 'attendance'
    | 'grades'
    | 'finance'
    | 'homework'
    | 'announcements'
    | 'exams'
    | 'behavior'
    | 'admin_message';
  title: string;
  body: string;
  relatedType?: string | null;
  relatedId?: number | null;
  isRead: number;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  userId?: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousValue?: string | null;
  newValue?: string | null;
  createdAt: string;
}

export interface PasswordResetRequest {
  id: number;
  phone: string;
  userId?: number | null;
  userName?: string | null;
  userRole?: string | null;
  parentPhone?: string | null;
  parentName?: string | null;
  status: 'pending' | 'issued' | 'completed' | 'rejected';
  whatsappStatus: 'not_sent' | 'manual_ready' | 'whatsapp_opened';
  notes?: string;
  requestedAt: string;
  handledBy?: number | null;
  handledAt?: string | null;
}

export interface BackupSnapshot {
  id: number;
  backupType: 'manual' | 'scheduled_daily';
  checksumSha256: string;
  recordsCount: number;
  r2ObjectsCount: number;
  sizeBytes: number;
  r2Key: string;
  isEncrypted?: number;
  createdByName: string;
  createdAt: string;
}
