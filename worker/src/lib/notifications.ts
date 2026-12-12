import type { D1Database } from '../types';
import type { AppNotification } from '../../../shared/types';

export async function createNotification(
  db: D1Database,
  params: {
    userId: number;
    category: AppNotification['category'];
    title: string;
    body: string;
    relatedType?: string;
    relatedId?: number;
  }
): Promise<void> {
  await db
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
}

export async function notifyStudentAndParents(
  db: D1Database,
  studentId: number,
  category: AppNotification['category'],
  title: string,
  body: string,
  relatedType?: string,
  relatedId?: number
): Promise<void> {
  const student = await db
    .prepare(`SELECT user_id FROM students WHERE id = ?`)
    .bind(studentId)
    .first<{ user_id: number | null }>();

  if (student?.user_id) {
    await createNotification(db, {
      userId: student.user_id,
      category,
      title,
      body,
      relatedType,
      relatedId,
    });
  }

  const parents = await db
    .prepare(`SELECT parent_user_id FROM parent_students WHERE student_id = ?`)
    .bind(studentId)
    .all<{ parent_user_id: number }>();

  for (const p of parents.results) {
    await createNotification(db, {
      userId: p.parent_user_id,
      category,
      title,
      body,
      relatedType,
      relatedId,
    });
  }
}
