import type { AppNotification } from '../../../shared/types';
import { scheduleBackgroundTask, type D1Database, type ExecutionContextLike, type WorkerEnv } from '../types';
import { dispatchPushToUser } from './webpush';

const CATEGORY_TO_SECTION: Record<AppNotification['category'], string> = {
  attendance: 'attendance',
  grades: 'exams',
  finance: 'finance',
  homework: 'homework',
  announcements: 'communications',
  exams: 'schedules',
  behavior: 'behavior',
  admin_message: 'communications',
};

function isWorkerEnv(target: D1Database | WorkerEnv): target is WorkerEnv {
  return 'DB' in target;
}

export async function createNotification(
  dbOrEnv: D1Database | WorkerEnv,
  params: {
    userId: number;
    category: AppNotification['category'];
    title: string;
    body: string;
    relatedType?: string;
    relatedId?: number;
    dedupeKey?: string;
    execCtx?: ExecutionContextLike;
  }
): Promise<void> {
  const db = isWorkerEnv(dbOrEnv) ? dbOrEnv.DB : dbOrEnv;
  const ins = await db
    .prepare(
      `INSERT INTO notifications (user_id, category, title, body, related_type, related_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      params.userId,
      params.category,
      params.title,
      params.body,
      params.relatedType ?? null,
      params.relatedId ?? null
    )
    .run();

  if (isWorkerEnv(dbOrEnv)) {
    const section = CATEGORY_TO_SECTION[params.category] || 'dashboard';
    const dedupeKey =
      params.dedupeKey ||
      `${params.category}:${params.relatedType || 'item'}:${params.relatedId ?? ins.meta.last_row_id}`;

    scheduleBackgroundTask(
      params.execCtx,
      dispatchPushToUser(
        dbOrEnv,
        params.userId,
        {
          title: params.title,
          body: params.body,
          category: params.category,
          section,
          url: `/?section=${section}`,
          tag: dedupeKey,
          relatedId: params.relatedId ?? ins.meta.last_row_id,
          urgency: params.category === 'admin_message' || params.category === 'behavior' ? 'high' : 'normal',
        },
        dedupeKey
      )
    );
  }
}

export async function notifyStudentAndParents(
  dbOrEnv: D1Database | WorkerEnv,
  studentId: number,
  category: AppNotification['category'],
  title: string,
  body: string,
  relatedType?: string,
  relatedId?: number,
  execCtx?: ExecutionContextLike
): Promise<void> {
  const db = isWorkerEnv(dbOrEnv) ? dbOrEnv.DB : dbOrEnv;
  const student = await db
    .prepare(`SELECT user_id FROM students WHERE id = ?`)
    .bind(studentId)
    .first<{ user_id: number | null }>();

  const dedupeBase = `${category}:${relatedType || 'stu'}:${relatedId ?? studentId}:${title}`;

  if (student?.user_id) {
    await createNotification(dbOrEnv, {
      userId: student.user_id,
      category,
      title,
      body,
      relatedType,
      relatedId,
      dedupeKey: dedupeBase,
      execCtx,
    });
  }

  const parents = await db
    .prepare(`SELECT parent_user_id FROM parent_students WHERE student_id = ?`)
    .bind(studentId)
    .all<{ parent_user_id: number }>();

  for (const p of parents.results) {
    await createNotification(dbOrEnv, {
      userId: p.parent_user_id,
      category,
      title,
      body,
      relatedType,
      relatedId,
      dedupeKey: dedupeBase,
      execCtx,
    });
  }
}
