import type { D1Database } from '../types';

export interface AuditEntryInput {
  userId?: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  previousValue?: unknown;
  newValue?: unknown;
}

export async function writeAuditLog(db: D1Database, entry: AuditEntryInput): Promise<void> {
  await db
    .prepare(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, previous_value, new_value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      entry.userId ?? null,
      entry.userName,
      entry.userRole,
      entry.action,
      entry.entityType,
      entry.entityId != null ? String(entry.entityId) : null,
      entry.previousValue !== undefined ? JSON.stringify(entry.previousValue) : null,
      entry.newValue !== undefined ? JSON.stringify(entry.newValue) : null
    )
    .run();
}
