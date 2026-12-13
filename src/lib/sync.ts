import { apiFetch, getAuthToken, resolveApiUrl } from './api';
import {
  deleteOutboxMutation,
  getOfflineDataset,
  getOutboxMutations,
  getSyncMeta,
  pruneCachedEndpoints,
  saveOfflineDataset,
  saveSyncMeta,
  updateOutboxMutationError,
} from './indexeddb';

interface DeltaSyncResponse {
  mode: 'full' | 'delta';
  since: string | null;
  serverTime: string;
  academicYearId: number;
  userRole: string;
  school: unknown;
  academicYears: unknown[];
  stages: unknown[];
  grades: unknown[];
  sections: unknown[];
  subjects: unknown[];
  examTypes: unknown[];
  students: Array<{ id: number }>;
  timetables: Array<{ id: number }>;
  examSchedules: Array<{ id: number }>;
  studentGrades: Array<{ id: number }>;
  homeworks: Array<{ id: number }>;
  attendance: Array<{ id: number }>;
  tuitionPlans: Array<{ id: number }>;
  financialLedger: Array<{ id: number }>;
  announcements: Array<{ id: number }>;
  adminMessages: Array<{ id: number }>;
  notifications: Array<{ id: number }>;
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

export function isDataSaverOrVerySlowNetwork(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g';
}

function mergeRowsById<T extends { id: number }>(existing: T[] | undefined, incoming: T[]): T[] {
  if (!existing || existing.length === 0) return incoming;
  const map = new Map<number, T>();
  for (const row of existing) {
    map.set(row.id, row);
  }
  for (const row of incoming) {
    map.set(row.id, row);
  }
  return Array.from(map.values()).sort((a, b) => b.id - a.id);
}

export type SyncStatus = 'synced' | 'not_modified' | 'offline' | 'deferred_saver' | 'skipped' | 'error';

export interface SyncResult {
  ok: boolean;
  status: SyncStatus;
  syncedAt?: string;
  flushedCount?: number;
}

let syncInFlight: Promise<SyncResult> | null = null;

export async function flushOfflineOutbox(scopeKey: string): Promise<{ flushed: number; remaining: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const pending = await getOutboxMutations(scopeKey);
    return { flushed: 0, remaining: pending.length };
  }
  if (!getAuthToken()) {
    const pending = await getOutboxMutations(scopeKey);
    return { flushed: 0, remaining: pending.length };
  }

  const queue = await getOutboxMutations(scopeKey);
  let flushed = 0;

  for (const item of queue) {
    if (!item.id) continue;
    try {
      const payload =
        item.body && typeof item.body === 'object' && item.idempotencyKey
          ? { ...(item.body as Record<string, unknown>), idempotencyKey: item.idempotencyKey }
          : item.body;

      await apiFetch(item.path, {
        method: item.method,
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
      });
      await deleteOutboxMutation(item.id);
      flushed++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      // Drop permanently invalid 4xx requests after recording so they don't wedge the queue forever, keep 5xx/network
      const status = (err as { status?: number })?.status;
      if (status && status >= 400 && status < 500 && status !== 401 && status !== 429) {
        await deleteOutboxMutation(item.id);
      } else {
        await updateOutboxMutationError(item.id, item.retryCount + 1, msg);
      }
    }
  }

  const remaining = (await getOutboxMutations(scopeKey)).length;
  return { flushed, remaining };
}

export async function runDeltaSync(params: {
  scopeKey: string;
  academicYearId: number;
  forceFull?: boolean;
  isBackground?: boolean;
}): Promise<SyncResult> {
  if (syncInFlight) return syncInFlight;

  const task: Promise<SyncResult> = (async (): Promise<SyncResult> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, status: 'offline' as const };
    }
    if (!getAuthToken()) {
      return { ok: false, status: 'skipped' as const };
    }
    if (params.isBackground && !params.forceFull && isDataSaverOrVerySlowNetwork()) {
      return { ok: false, status: 'deferred_saver' as const };
    }

    const outboxRes = await flushOfflineOutbox(params.scopeKey);

    const prevMeta = await getSyncMeta(params.scopeKey);
    const sameYear = prevMeta?.activeYearId === params.academicYearId;
    const since = !params.forceFull && sameYear ? prevMeta?.lastSyncServerTime : null;
    const etag = !params.forceFull && sameYear ? prevMeta?.syncEtag : null;

    const query = new URLSearchParams({ academicYearId: String(params.academicYearId) });
    if (since) query.set('since', since);

    const headers = new Headers({
      Authorization: `Bearer ${getAuthToken()}`,
    });
    if (etag) headers.set('If-None-Match', etag);

    const res = await fetch(resolveApiUrl(`/api/sync/delta?${query.toString()}`), {
      method: 'GET',
      headers,
    });

    const nowIso = new Date().toISOString();

    if (res.status === 304) {
      await saveSyncMeta({
        scopeKey: params.scopeKey,
        lastSyncAt: nowIso,
        lastSyncServerTime: prevMeta?.lastSyncServerTime ?? nowIso,
        syncEtag: etag,
        activeYearId: params.academicYearId,
      });
      return { ok: true, status: 'not_modified' as const, syncedAt: nowIso, flushedCount: outboxRes.flushed };
    }

    if (!res.ok) {
      return { ok: false, status: 'error' as const, flushedCount: outboxRes.flushed };
    }

    const nextEtag = res.headers.get('ETag');
    const data = (await res.json()) as DeltaSyncResponse;

    const saveDirect = (name: string, val: unknown) =>
      saveOfflineDataset(params.scopeKey, name, val);

    const mergeAndSave = async <T extends { id: number }>(name: string, rows: T[]) => {
      if (data.mode === 'full' || !sameYear) {
        await saveDirect(name, rows);
        return;
      }
      if (rows.length === 0) return;
      const existing = await getOfflineDataset<T[]>(params.scopeKey, name);
      await saveDirect(name, mergeRowsById(existing?.data, rows));
    };

    await Promise.all([
      saveDirect('school', data.school),
      saveDirect('academicYears', data.academicYears),
      saveDirect('stages', data.stages),
      saveDirect('grades', data.grades),
      saveDirect('sections', data.sections),
      saveDirect('subjects', data.subjects),
      saveDirect('examTypes', data.examTypes),
      saveDirect('students', data.students),
      saveDirect('timetables', data.timetables),
      saveDirect('examSchedules', data.examSchedules),
      saveDirect('tuitionPlans', data.tuitionPlans),
      mergeAndSave('studentGrades', data.studentGrades),
      mergeAndSave('homeworks', data.homeworks),
      mergeAndSave('attendance', data.attendance),
      mergeAndSave('financialLedger', data.financialLedger),
      mergeAndSave('announcements', data.announcements),
      mergeAndSave('adminMessages', data.adminMessages),
      mergeAndSave('notifications', data.notifications),
    ]);

    await saveSyncMeta({
      scopeKey: params.scopeKey,
      lastSyncAt: nowIso,
      lastSyncServerTime: data.serverTime,
      syncEtag: nextEtag,
      activeYearId: params.academicYearId,
    });

    await pruneCachedEndpoints(params.scopeKey, false);

    return { ok: true, status: 'synced' as const, syncedAt: nowIso, flushedCount: outboxRes.flushed };
  })();

  syncInFlight = task.finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}
