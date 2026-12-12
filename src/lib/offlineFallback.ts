import { getOfflineDataset } from './indexeddb';

function filterByQuery(
  rows: Array<Record<string, unknown>>,
  params: URLSearchParams
): Array<Record<string, unknown>> {
  let out = rows;
  const studentId = params.get('studentId');
  const sectionId = params.get('sectionId');
  const gradeId = params.get('gradeId');
  const subjectId = params.get('subjectId');
  const examTypeId = params.get('examTypeId');
  const entryType = params.get('entryType');
  const date = params.get('date');
  const month = params.get('month');
  const q = params.get('q')?.trim().toLowerCase();

  if (studentId) out = out.filter((r) => String(r.studentId) === studentId);
  if (sectionId) out = out.filter((r) => String(r.sectionId) === sectionId);
  if (gradeId) out = out.filter((r) => String(r.gradeId) === gradeId);
  if (subjectId) out = out.filter((r) => String(r.subjectId) === subjectId);
  if (examTypeId) out = out.filter((r) => String(r.examTypeId) === examTypeId);
  if (entryType) out = out.filter((r) => String(r.entryType) === entryType);
  if (date) out = out.filter((r) => String(r.attendanceDate) === date);
  if (month) out = out.filter((r) => String(r.attendanceDate || '').startsWith(month));
  if (q) {
    out = out.filter(
      (r) =>
        String(r.fullName || '').toLowerCase().includes(q) ||
        String(r.schoolCode || '').toLowerCase().includes(q) ||
        String(r.phone || '').toLowerCase().includes(q)
    );
  }
  return out;
}

export async function resolveDeltaOfflineFallback<T>(
  scopeKey: string,
  fullPath: string
): Promise<T | null> {
  const [pathname, queryStr = ''] = fullPath.split('?');
  const params = new URLSearchParams(queryStr);

  if (pathname === '/api/school') {
    const entry = await getOfflineDataset(scopeKey, 'school');
    return entry ? ({ school: entry.data } as T) : null;
  }
  if (pathname === '/api/academic-years') {
    const entry = await getOfflineDataset(scopeKey, 'academicYears');
    return entry ? ({ academicYears: entry.data } as T) : null;
  }
  if (pathname === '/api/structure') {
    const [stages, grades, sections, subjects] = await Promise.all([
      getOfflineDataset(scopeKey, 'stages'),
      getOfflineDataset(scopeKey, 'grades'),
      getOfflineDataset(scopeKey, 'sections'),
      getOfflineDataset(scopeKey, 'subjects'),
    ]);
    if (!stages || !grades || !sections || !subjects) return null;
    return {
      academicYearId: Number(params.get('academicYearId') || 1),
      stages: stages.data,
      grades: grades.data,
      sections: sections.data,
      subjects: subjects.data,
    } as T;
  }
  if (pathname === '/api/exam-types') {
    const entry = await getOfflineDataset(scopeKey, 'examTypes');
    return entry ? ({ examTypes: entry.data } as T) : null;
  }
  if (pathname === '/api/students') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'students');
    return entry ? ({ students: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/timetables') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'timetables');
    return entry ? ({ slots: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/exam-schedules') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'examSchedules');
    return entry ? ({ schedules: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/grades-sheet') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'studentGrades');
    return entry ? ({ grades: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/homeworks') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'homeworks');
    return entry ? ({ homeworks: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/attendance') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'attendance');
    return entry ? ({ records: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/finance/tuition') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'tuitionPlans');
    return entry ? ({ plans: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/finance/ledger') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'financialLedger');
    return entry ? ({ entries: filterByQuery(entry.data, params) } as T) : null;
  }
  if (pathname === '/api/announcements') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'announcements');
    return entry ? ({ announcements: entry.data } as T) : null;
  }
  if (pathname === '/api/messages') {
    const entry = await getOfflineDataset<Array<Record<string, unknown>>>(scopeKey, 'adminMessages');
    return entry ? ({ messages: entry.data } as T) : null;
  }
  if (pathname === '/api/notifications') {
    const entry = await getOfflineDataset<Array<{ isRead?: number }>>(scopeKey, 'notifications');
    if (!entry) return null;
    const unreadCount = entry.data.filter((n) => !n.isRead).length;
    return { notifications: entry.data, unreadCount } as T;
  }
  return null;
}
