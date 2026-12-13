PRAGMA foreign_keys = ON;

-- 1. Single-School Configuration
CREATE TABLE IF NOT EXISTS school_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  school_name_ar TEXT NOT NULL,
  school_name_en TEXT NOT NULL,
  instance_code TEXT NOT NULL,
  principal_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT 'بغداد',
  logo_url TEXT NOT NULL DEFAULT '/assets/aistudio/______________________________0412d92a.png',
  stamp_url TEXT NOT NULL DEFAULT '',
  signature_text TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'IQD',
  passing_score_default REAL NOT NULL DEFAULT 50,
  max_score_default REAL NOT NULL DEFAULT 100,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Academic Years
CREATE TABLE IF NOT EXISTS academic_years (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'archived', 'upcoming')) DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Educational Stages (Primary, Intermediate, Preparatory)
CREATE TABLE IF NOT EXISTS stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE CHECK (code IN ('primary', 'intermediate', 'preparatory')),
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 4. Grades
CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage_id INTEGER NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_grades_stage ON grades(stage_id);

-- 5. Sections per Grade & Academic Year
CREATE TABLE IF NOT EXISTS sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grade_id INTEGER NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  room_name TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 35,
  UNIQUE(grade_id, academic_year_id, name)
);
CREATE INDEX IF NOT EXISTS idx_sections_year_grade ON sections(academic_year_id, grade_id);

-- 6. Subjects
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grade_id INTEGER NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  max_score REAL NOT NULL DEFAULT 100,
  passing_score REAL NOT NULL DEFAULT 50,
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_subjects_grade ON subjects(grade_id);

-- 7. Users & Fixed 6 Roles
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('principal', 'vice_admin', 'accountant', 'teacher', 'student', 'parent')),
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- 8. Active Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- 9. Password Reset Requests (Manual WhatsApp link dispatch only)
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'issued', 'completed', 'rejected')) DEFAULT 'pending',
  otp_hash TEXT,
  otp_expires_at TEXT,
  whatsapp_status TEXT NOT NULL CHECK (whatsapp_status IN ('not_sent', 'manual_ready', 'whatsapp_opened')) DEFAULT 'not_sent',
  notes TEXT DEFAULT '',
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  handled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  handled_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pwd_reset_status ON password_reset_requests(status);
CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_requests(user_id);

-- 10. Students
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  school_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')) DEFAULT 'male',
  birth_date TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  blood_group TEXT DEFAULT '',
  health_status TEXT NOT NULL DEFAULT 'سليم',
  allergies TEXT NOT NULL DEFAULT 'لا يوجد',
  emergency_contact_name TEXT NOT NULL DEFAULT '',
  emergency_contact_phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('active', 'transferred', 'graduated', 'suspended')) DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_students_name ON students(full_name);
CREATE INDEX IF NOT EXISTS idx_students_code ON students(school_code);

-- 11. Student Academic History per Year (Enables Multi-Year Archive & Promotion)
CREATE TABLE IF NOT EXISTS student_academic_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  stage_id INTEGER NOT NULL REFERENCES stages(id),
  grade_id INTEGER NOT NULL REFERENCES grades(id),
  section_id INTEGER NOT NULL REFERENCES sections(id),
  enrollment_status TEXT NOT NULL CHECK (enrollment_status IN ('enrolled', 'promoted', 'retained', 'graduated', 'transferred')) DEFAULT 'enrolled',
  final_average REAL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, academic_year_id)
);
CREATE INDEX IF NOT EXISTS idx_sar_year_section ON student_academic_records(academic_year_id, section_id);

-- 12. Parent-to-Students Many-to-Many Link (One Parent Account for Multiple Children)
CREATE TABLE IF NOT EXISTS parent_students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'ولي الأمر',
  UNIQUE(parent_user_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_parent_students_parent ON parent_students(parent_user_id);

-- 13. Staff & Teachers Basic Profiles (No HR bloat, no staff attendance)
CREATE TABLE IF NOT EXISTS staff_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  national_id TEXT DEFAULT '',
  address TEXT DEFAULT '',
  job_title TEXT NOT NULL,
  staff_type TEXT NOT NULL CHECK (staff_type IN ('teacher', 'admin_staff', 'service_staff')) DEFAULT 'teacher',
  specialty TEXT DEFAULT '',
  base_salary REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('active', 'on_leave', 'inactive')) DEFAULT 'active',
  hire_date TEXT NOT NULL DEFAULT (date('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_staff_type ON staff_profiles(staff_type);

-- 14. Teacher Subject-Section Assignments
CREATE TABLE IF NOT EXISTS teacher_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  UNIQUE(teacher_user_id, academic_year_id, section_id, subject_id)
);

-- 15. Staff Leaves (Admin Only)
CREATE TABLE IF NOT EXISTS staff_leaves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual', 'sick', 'emergency', 'unpaid')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  days_count INTEGER NOT NULL DEFAULT 1,
  notes TEXT DEFAULT '',
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16. Student Attendance
CREATE TABLE IF NOT EXISTS attendance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES sections(id),
  subject_id INTEGER REFERENCES subjects(id),
  period_number INTEGER DEFAULT 0,
  attendance_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late')),
  notes TEXT DEFAULT '',
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, attendance_date, section_id, period_number)
);
CREATE INDEX IF NOT EXISTS idx_att_date_section ON attendance_records(attendance_date, section_id);

-- 17. Attendance Change History
CREATE TABLE IF NOT EXISTS attendance_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attendance_id INTEGER NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by INTEGER NOT NULL REFERENCES users(id),
  reason TEXT DEFAULT '',
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 18. Exam Types (Customizable per School & Year)
CREATE TABLE IF NOT EXISTS exam_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  stage_id INTEGER REFERENCES stages(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('monthly', 'midyear', 'final', 'custom')),
  weight_percent REAL NOT NULL DEFAULT 25,
  max_score REAL NOT NULL DEFAULT 100,
  is_published INTEGER NOT NULL DEFAULT 0
);

-- 19. Student Grades
CREATE TABLE IF NOT EXISTS student_grades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  exam_type_id INTEGER NOT NULL REFERENCES exam_types(id) ON DELETE CASCADE,
  score REAL NOT NULL DEFAULT 0,
  max_score REAL NOT NULL DEFAULT 100,
  passing_score REAL NOT NULL DEFAULT 50,
  is_approved INTEGER NOT NULL DEFAULT 0,
  approved_by INTEGER REFERENCES users(id),
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  notes TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, academic_year_id, subject_id, exam_type_id)
);
CREATE INDEX IF NOT EXISTS idx_grades_student_year ON student_grades(student_id, academic_year_id);

-- 20. Homework (Read-only for students/parents, no submissions)
CREATE TABLE IF NOT EXISTS homeworks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  due_date TEXT NOT NULL,
  attachment_url TEXT,
  attachment_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_hw_section ON homeworks(academic_year_id, section_id);

-- 21. Class Timetables
CREATE TABLE IF NOT EXISTS timetable_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_user_id INTEGER NOT NULL REFERENCES users(id),
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  period_number INTEGER NOT NULL CHECK (period_number BETWEEN 1 AND 10),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  room_name TEXT NOT NULL DEFAULT '',
  UNIQUE(academic_year_id, section_id, day_of_week, period_number)
);
CREATE INDEX IF NOT EXISTS idx_tt_teacher_slot ON timetable_slots(academic_year_id, teacher_user_id, day_of_week, period_number);

-- 22. Exam Schedules
CREATE TABLE IF NOT EXISTS exam_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  stage_id INTEGER NOT NULL REFERENCES stages(id),
  grade_id INTEGER NOT NULL REFERENCES grades(id),
  section_id INTEGER REFERENCES sections(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  exam_type_id INTEGER NOT NULL REFERENCES exam_types(id) ON DELETE CASCADE,
  exam_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_published INTEGER NOT NULL DEFAULT 0
);

-- 23. Behavior & Discipline (No points system)
CREATE TABLE IF NOT EXISTS behavior_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL CHECK (record_type IN ('violation', 'warning', 'admin_note')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  action_taken TEXT NOT NULL DEFAULT '',
  incident_date TEXT NOT NULL,
  notify_parent INTEGER NOT NULL DEFAULT 1,
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_behavior_student ON behavior_records(student_id);

-- 24. Student Tuition Plans
CREATE TABLE IF NOT EXISTS tuition_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  total_amount REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  discount_reason TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, academic_year_id)
);

-- 25. Financial Ledger (Immutable — approved entries cannot be deleted, only reversed)
CREATE TABLE IF NOT EXISTS financial_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('tuition_payment', 'other_revenue', 'expense', 'salary_payment', 'reversal')),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  category TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount >= 0),
  student_id INTEGER REFERENCES students(id),
  staff_id INTEGER REFERENCES staff_profiles(id),
  beneficiary TEXT NOT NULL DEFAULT '',
  receipt_number TEXT UNIQUE,
  idempotency_key TEXT UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  entry_date TEXT NOT NULL DEFAULT (date('now')),
  status TEXT NOT NULL CHECK (status IN ('approved', 'reversed')) DEFAULT 'approved',
  reversed_entry_id INTEGER REFERENCES financial_ledger(id),
  reversal_reason TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ledger_year_type ON financial_ledger(academic_year_id, entry_type, status);
CREATE INDEX IF NOT EXISTS idx_ledger_student ON financial_ledger(student_id);

-- 26. Staff Salary Monthly Records
CREATE TABLE IF NOT EXISTS salary_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  salary_month TEXT NOT NULL,
  due_amount REAL NOT NULL DEFAULT 0,
  paid_amount REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(staff_id, academic_year_id, salary_month)
);

-- 27. Announcements, Admin Messages & In-App Notifications
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_role TEXT DEFAULT 'all',
  target_stage_id INTEGER REFERENCES stages(id),
  target_grade_id INTEGER REFERENCES grades(id),
  target_section_id INTEGER REFERENCES sections(id),
  attachment_url TEXT,
  attachment_name TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  recipient_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_msg_recipient ON admin_messages(recipient_user_id);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('attendance', 'grades', 'finance', 'homework', 'announcements', 'exams', 'behavior', 'admin_message')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  related_type TEXT,
  related_id INTEGER,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);

-- 28. Immutable Audit Log, R2 Object Registry & Backups
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  previous_value TEXT,
  new_value TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS r2_objects_meta (
  r2_key TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  visibility TEXT NOT NULL CHECK (visibility IN ('private', 'public_branding')) DEFAULT 'private',
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_r2_category ON r2_objects_meta(category);
CREATE INDEX IF NOT EXISTS idx_r2_student ON r2_objects_meta(student_id);
CREATE INDEX IF NOT EXISTS idx_sar_student ON student_academic_records(student_id);
CREATE INDEX IF NOT EXISTS idx_parent_students_student ON parent_students(student_id);
CREATE INDEX IF NOT EXISTS idx_salary_staff_year ON salary_records(staff_id, academic_year_id);

CREATE TABLE IF NOT EXISTS backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  backup_type TEXT NOT NULL CHECK (backup_type IN ('manual', 'scheduled_daily')),
  checksum_sha256 TEXT NOT NULL,
  records_count INTEGER NOT NULL,
  r2_objects_count INTEGER NOT NULL,
  size_bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  is_encrypted INTEGER NOT NULL DEFAULT 0,
  created_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- =========================================================================
-- Initial Single-School Structural Setup for Al Mumayizeen School (No Fake Data)
-- =========================================================================
INSERT OR IGNORE INTO school_config (
  id, school_name_ar, school_name_en, instance_code, principal_name, city, address
) VALUES (
  1, 'مدرسة المتميزين الأهلية', 'Al Mumayizeen Private School', 'AL_MUMAYIZEEN_01', 'إدارة المدرسة', 'بغداد', 'بغداد - العراق'
);

INSERT OR IGNORE INTO academic_years (id, name, start_date, end_date, status)
VALUES (1, '2025-2026', '2025-09-15', '2026-06-30', 'active');

INSERT OR IGNORE INTO stages (id, name_ar, name_en, code, sort_order, is_active) VALUES
  (1, 'المرحلة الابتدائية', 'Primary Stage', 'primary', 1, 1),
  (2, 'المرحلة المتوسطة', 'Intermediate Stage', 'intermediate', 2, 1),
  (3, 'المرحلة الإعدادية', 'Preparatory Stage', 'preparatory', 3, 1);

INSERT OR IGNORE INTO grades (id, stage_id, name_ar, name_en, sort_order, is_active) VALUES
  (1, 1, 'الأول الابتدائي', 'Grade 1 Primary', 1, 1),
  (2, 1, 'الثاني الابتدائي', 'Grade 2 Primary', 2, 1),
  (3, 1, 'الثالث الابتدائي', 'Grade 3 Primary', 3, 1),
  (4, 1, 'الرابع الابتدائي', 'Grade 4 Primary', 4, 1),
  (5, 1, 'الخامس الابتدائي', 'Grade 5 Primary', 5, 1),
  (6, 1, 'السادس الابتدائي', 'Grade 6 Primary', 6, 1),
  (7, 2, 'الأول المتوسط', 'Grade 7 Intermediate', 7, 1),
  (8, 2, 'الثاني المتوسط', 'Grade 8 Intermediate', 8, 1),
  (9, 2, 'الثالث المتوسط', 'Grade 9 Intermediate', 9, 1),
  (10, 3, 'الرابع العلمي', 'Grade 10 Preparatory (Sci)', 10, 1),
  (11, 3, 'الخامس العلمي', 'Grade 11 Preparatory (Sci)', 11, 1),
  (12, 3, 'السادس العلمي', 'Grade 12 Preparatory (Sci)', 12, 1);

INSERT OR IGNORE INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES
  (1, 1, 'أ', 'قاعة 101', 30),
  (7, 1, 'أ', 'قاعة 201', 35),
  (10, 1, 'أ', 'قاعة 301', 35);

INSERT OR IGNORE INTO subjects (grade_id, name_ar, name_en, max_score, passing_score) VALUES
  (1, 'اللغة العربية', 'Arabic Language', 100, 50),
  (1, 'الرياضيات', 'Mathematics', 100, 50),
  (1, 'اللغة الإنكليزية', 'English Language', 100, 50),
  (1, 'العلوم', 'Science', 100, 50),
  (7, 'التربية الإسلامية', 'Islamic Education', 100, 50),
  (7, 'اللغة العربية', 'Arabic Language', 100, 50),
  (7, 'اللغة الإنكليزية', 'English Language', 100, 50),
  (7, 'الرياضيات', 'Mathematics', 100, 50),
  (7, 'الفيزياء', 'Physics', 100, 50),
  (7, 'الكيمياء', 'Chemistry', 100, 50),
  (10, 'اللغة العربية', 'Arabic Language', 100, 50),
  (10, 'اللغة الإنكليزية', 'English Language', 100, 50),
  (10, 'الرياضيات', 'Mathematics', 100, 50),
  (10, 'الفيزياء', 'Physics', 100, 50),
  (10, 'الكيمياء', 'Chemistry', 100, 50),
  (10, 'الأحياء', 'Biology', 100, 50);

INSERT OR IGNORE INTO exam_types (academic_year_id, stage_id, name_ar, name_en, category, weight_percent, max_score) VALUES
  (1, NULL, 'امتحان الشهر الأول', 'First Monthly Exam', 'monthly', 20, 100),
  (1, NULL, 'امتحان الشهر الثاني', 'Second Monthly Exam', 'monthly', 20, 100),
  (1, NULL, 'امتحان نصف السنة', 'Mid-Year Exam', 'midyear', 30, 100),
  (1, NULL, 'الامتحان النهائي', 'Final Exam', 'final', 30, 100);
