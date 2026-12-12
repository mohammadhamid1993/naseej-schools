import type { AcademicYear, AuthUser, SchoolConfig } from '../../shared/types';

const DB_NAME = 'naseej-schools-offline-v1';
const DB_VERSION = 1;

export interface OfflineSessionSnapshot {
  key: 'active';
  scopeKey: string;
  user: AuthUser;
  school: SchoolConfig | null;
  academicYears: AcademicYear[];
  activeYearId: number;
  ivBase64?: string;
  encryptedTokenBase64?: string;
  savedAt: string;
  expiresAt: string;
}

export interface OfflineDatasetEntry<T = unknown> {
  compositeKey: string;
  scopeKey: string;
  datasetName: string;
  etag?: string;
  data: T;
  sizeBytes: number;
  updatedAt: string;
}

export interface OfflineSyncMeta {
  scopeKey: string;
  lastSyncAt: string | null;
  lastSyncServerTime: string | null;
  syncEtag: string | null;
  activeYearId: number;
}

export interface OutboxMutation {
  id?: number;
  scopeKey: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  idempotencyKey?: string;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function makeScopeKey(instanceCode: string | undefined, userId: number): string {
  return `${instanceCode || 'AL_MUMAYIZEEN_01'}:${userId}`;
}

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('cryptoKeys')) {
          db.createObjectStore('cryptoKeys', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('datasets')) {
          const store = db.createObjectStore('datasets', { keyPath: 'compositeKey' });
          store.createIndex('by_scope', 'scopeKey', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'scopeKey' });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          const outbox = db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
          outbox.createIndex('by_scope', 'scopeKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open IndexedDB'));
      };
    });
  }
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

async function getOrCreateDeviceWrapKey(db: IDBDatabase): Promise<CryptoKey | null> {
  try {
    if (!crypto?.subtle) return null;
    const txRead = db.transaction('cryptoKeys', 'readonly');
    const existing = await reqToPromise<{ id: string; key: CryptoKey } | undefined>(
      txRead.objectStore('cryptoKeys').get('device_session_key')
    );
    if (existing?.key) return existing.key;

    const key = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false, // non-extractable key inside IndexedDB!
      ['encrypt', 'decrypt']
    );
    const txWrite = db.transaction('cryptoKeys', 'readwrite');
    txWrite.objectStore('cryptoKeys').put({ id: 'device_session_key', key });
    await txDone(txWrite);
    return key;
  } catch {
    return null;
  }
}

export async function saveOfflineSession(params: {
  scopeKey: string;
  user: AuthUser;
  school: SchoolConfig | null;
  academicYears: AcademicYear[];
  activeYearId: number;
  authToken?: string | null;
}): Promise<void> {
  try {
    const db = await openOfflineDb();
    let ivBase64: string | undefined;
    let encryptedTokenBase64: string | undefined;

    if (params.authToken) {
      const wrapKey = await getOrCreateDeviceWrapKey(db);
      if (wrapKey) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const cipher = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv },
          wrapKey,
          new TextEncoder().encode(params.authToken)
        );
        ivBase64 = bytesToBase64(iv);
        encryptedTokenBase64 = bytesToBase64(new Uint8Array(cipher));
      }
    } else {
      // Preserve previously sealed token if refreshing profile without passing raw token
      const txRead = db.transaction('sessions', 'readonly');
      const prev = await reqToPromise<OfflineSessionSnapshot | undefined>(
        txRead.objectStore('sessions').get('active')
      );
      if (prev?.scopeKey === params.scopeKey) {
        ivBase64 = prev.ivBase64;
        encryptedTokenBase64 = prev.encryptedTokenBase64;
      }
    }

    const now = Date.now();
    const snapshot: OfflineSessionSnapshot = {
      key: 'active',
      scopeKey: params.scopeKey,
      user: params.user,
      school: params.school,
      academicYears: params.academicYears,
      activeYearId: params.activeYearId,
      ivBase64,
      encryptedTokenBase64,
      savedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };

    const tx = db.transaction('sessions', 'readwrite');
    tx.objectStore('sessions').put(snapshot);
    await txDone(tx);
  } catch {
    // Graceful no-op when storage unavailable
  }
}

export async function restoreOfflineSession(): Promise<{
  snapshot: OfflineSessionSnapshot;
  token: string | null;
} | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('sessions', 'readonly');
    const snap = await reqToPromise<OfflineSessionSnapshot | undefined>(
      tx.objectStore('sessions').get('active')
    );
    if (!snap) return null;
    if (new Date(snap.expiresAt).getTime() <= Date.now()) {
      await clearAllOfflineSessions();
      return null;
    }

    let token: string | null = null;
    if (snap.ivBase64 && snap.encryptedTokenBase64) {
      const wrapKey = await getOrCreateDeviceWrapKey(db);
      if (wrapKey) {
        try {
          const iv = base64ToBytes(snap.ivBase64);
          const cipher = base64ToBytes(snap.encryptedTokenBase64);
          const plainBuf = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: iv as BufferSource },
            wrapKey,
            cipher as BufferSource
          );
          token = new TextDecoder().decode(plainBuf);
        } catch {
          token = null;
        }
      }
    }

    return { snapshot: snap, token };
  } catch {
    return null;
  }
}

export async function clearAllOfflineSessions(): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(['sessions', 'cryptoKeys'], 'readwrite');
    tx.objectStore('sessions').clear();
    tx.objectStore('cryptoKeys').clear();
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function saveOfflineDataset<T>(
  scopeKey: string,
  datasetName: string,
  data: T,
  etag?: string
): Promise<void> {
  try {
    const db = await openOfflineDb();
    const serialized = JSON.stringify(data);
    const sizeBytes = new TextEncoder().encode(serialized).byteLength;
    const entry: OfflineDatasetEntry<T> = {
      compositeKey: `${scopeKey}::${datasetName}`,
      scopeKey,
      datasetName,
      etag,
      data,
      sizeBytes,
      updatedAt: new Date().toISOString(),
    };
    const tx = db.transaction('datasets', 'readwrite');
    tx.objectStore('datasets').put(entry);
    await txDone(tx);
  } catch {
    // Ignore quota/private-mode errors cleanly
  }
}

export async function getOfflineDataset<T = unknown>(
  scopeKey: string,
  datasetName: string
): Promise<OfflineDatasetEntry<T> | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('datasets', 'readonly');
    const row = await reqToPromise<OfflineDatasetEntry<T> | undefined>(
      tx.objectStore('datasets').get(`${scopeKey}::${datasetName}`)
    );
    return row ?? null;
  } catch {
    return null;
  }
}

export async function getSyncMeta(scopeKey: string): Promise<OfflineSyncMeta | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('meta', 'readonly');
    const row = await reqToPromise<OfflineSyncMeta | undefined>(tx.objectStore('meta').get(scopeKey));
    return row ?? null;
  } catch {
    return null;
  }
}

export async function saveSyncMeta(meta: OfflineSyncMeta): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(meta);
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function enqueueOutboxMutation(
  mutation: Omit<OutboxMutation, 'id' | 'createdAt' | 'retryCount'>
): Promise<number | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('outbox', 'readwrite');
    const id = await reqToPromise<IDBValidKey>(
      tx.objectStore('outbox').add({
        ...mutation,
        createdAt: new Date().toISOString(),
        retryCount: 0,
      })
    );
    await txDone(tx);
    return typeof id === 'number' ? id : null;
  } catch {
    return null;
  }
}

export async function getOutboxMutations(scopeKey: string): Promise<OutboxMutation[]> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('outbox', 'readonly');
    const idx = tx.objectStore('outbox').index('by_scope');
    const rows = await reqToPromise<OutboxMutation[]>(idx.getAll(scopeKey));
    return rows.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  } catch {
    return [];
  }
}

export async function deleteOutboxMutation(id: number): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('outbox', 'readwrite');
    tx.objectStore('outbox').delete(id);
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function updateOutboxMutationError(id: number, retryCount: number, lastError: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('outbox', 'readwrite');
    const store = tx.objectStore('outbox');
    const row = await reqToPromise<OutboxMutation | undefined>(store.get(id));
    if (row) {
      store.put({ ...row, retryCount, lastError });
    }
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function clearUserOfflineData(scopeKey?: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(['sessions', 'cryptoKeys', 'datasets', 'meta', 'outbox'], 'readwrite');
    tx.objectStore('sessions').clear();
    tx.objectStore('cryptoKeys').clear();

    if (!scopeKey) {
      tx.objectStore('datasets').clear();
      tx.objectStore('meta').clear();
      tx.objectStore('outbox').clear();
    } else {
      tx.objectStore('meta').delete(scopeKey);
      const dsIndex = tx.objectStore('datasets').index('by_scope');
      const dsKeys = await reqToPromise<IDBValidKey[]>(dsIndex.getAllKeys(scopeKey));
      for (const k of dsKeys) {
        tx.objectStore('datasets').delete(k);
      }
      const obIndex = tx.objectStore('outbox').index('by_scope');
      const obKeys = await reqToPromise<IDBValidKey[]>(obIndex.getAllKeys(scopeKey));
      for (const k of obKeys) {
        tx.objectStore('outbox').delete(k);
      }
    }
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function pruneCachedEndpoints(scopeKey: string, keepCoreOnly = false): Promise<number> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction('datasets', 'readwrite');
    const store = tx.objectStore('datasets');
    const rows = await reqToPromise<OfflineDatasetEntry[]>(store.index('by_scope').getAll(scopeKey));
    let freedBytes = 0;
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

    for (const row of rows) {
      const isEndpointCache = row.datasetName.startsWith('http:');
      const expired = new Date(row.updatedAt).getTime() < cutoff;
      if ((keepCoreOnly && isEndpointCache) || expired) {
        freedBytes += row.sizeBytes;
        store.delete(row.compositeKey);
      }
    }
    await txDone(tx);
    return freedBytes;
  } catch {
    return 0;
  }
}

export async function getOfflineStorageStats(scopeKey: string): Promise<{
  localDataBytes: number;
  datasetsCount: number;
  pendingOutboxCount: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}> {
  let localDataBytes = 0;
  let datasetsCount = 0;
  let pendingOutboxCount = 0;

  try {
    const db = await openOfflineDb();
    const tx = db.transaction(['datasets', 'outbox'], 'readonly');
    const rows = await reqToPromise<OfflineDatasetEntry[]>(
      tx.objectStore('datasets').index('by_scope').getAll(scopeKey)
    );
    datasetsCount = rows.length;
    localDataBytes = rows.reduce((sum, r) => sum + (r.sizeBytes || 0), 0);
    const outboxRows = await reqToPromise<OutboxMutation[]>(
      tx.objectStore('outbox').index('by_scope').getAll(scopeKey)
    );
    pendingOutboxCount = outboxRows.length;
  } catch {
    // Ignore
  }

  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      browserUsageBytes = est.usage ?? null;
      browserQuotaBytes = est.quota ?? null;
    } catch {
      // Ignore
    }
  }

  return {
    localDataBytes,
    datasetsCount,
    pendingOutboxCount,
    browserUsageBytes,
    browserQuotaBytes,
  };
}
