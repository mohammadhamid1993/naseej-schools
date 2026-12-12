-- Non-destructive idempotent index and defaults synchronization migration.
-- Preserves all existing data in D1 and ensures indexes and default school row exist.

CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_r2_category ON r2_objects_meta(category);
CREATE INDEX IF NOT EXISTS idx_r2_student ON r2_objects_meta(student_id);
CREATE INDEX IF NOT EXISTS idx_sar_student ON student_academic_records(student_id);
CREATE INDEX IF NOT EXISTS idx_parent_students_student ON parent_students(student_id);
CREATE INDEX IF NOT EXISTS idx_salary_staff_year ON salary_records(staff_id, academic_year_id);

INSERT OR IGNORE INTO school_config (
  id, school_name_ar, school_name_en, instance_code, principal_name, city, address
) VALUES (
  1, 'مدرسة المتميزين الأهلية', 'Al Mumayizeen Private School', 'AL_MUMAYIZEEN_01', 'إدارة المدرسة', 'بغداد', 'بغداد - العراق'
);
