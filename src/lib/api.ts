import { enqueueOutboxMutation, getOfflineDataset, saveOfflineDataset } from './indexeddb';
import { resolveDeltaOfflineFallback } from './offlineFallback';

let authToken: string | null = null;
let activeScopeKey: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOfflineScopeKey(scopeKey: string | null) {
  activeScopeKey = scopeKey;
}

export function getOfflineScopeKey(): string | null {
  return activeScopeKey;
}

export class ApiError extends Error {
  status: number;
  messageEn?: string;
  constructor(message: string, status: number, messageEn?: string) {
    super(message);
    this.status = status;
    this.messageEn = messageEn;
  }
}

const API_BASE_URL = ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || '').replace(
  /\/+$/,
  ''
);

export function resolveApiUrl(path: string): string {
  if (!API_BASE_URL || !path.startsWith('/api')) return path;
  return `${API_BASE_URL}${path}`;
}

// Explicit allowlist of safe read-only GET API routes that can be cached in user-scoped IndexedDB
// Sensitive auth/backup/audit/reset routes are deliberately excluded!
const CACHEABLE_GET_PREFIXES = [
  '/api/school',
  '/api/academic-years',
  '/api/structure',
  '/api/students',
  '/api/staff',
  '/api/teacher-assignments',
  '/api/attendance',
  '/api/exam-types',
  '/api/grades-sheet',
  '/api/student-transcript',
  '/api/homeworks',
  '/api/timetables',
  '/api/exam-schedules',
  '/api/behavior',
  '/api/finance/tuition',
  '/api/finance/ledger',
  '/api/finance/reports',
  '/api/announcements',
  '/api/messages',
  '/api/notifications',
  '/api/dashboard/executive',
];

function isCacheableGet(path: string, method?: string): boolean {
  if (method && method.toUpperCase() !== 'GET') return false;
  return CACHEABLE_GET_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const canCache = Boolean(activeScopeKey && isCacheableGet(path, method));
  const cacheDatasetName = `http:${path}`;

  const cachedEntry = canCache && activeScopeKey
    ? await getOfflineDataset<T>(activeScopeKey, cacheDatasetName)
    : null;

  // Serve directly from user-scoped IndexedDB when browser is offline
  if (typeof navigator !== 'undefined' && !navigator.onLine && canCache && activeScopeKey) {
    if (cachedEntry) {
      return cachedEntry.data;
    }
    const deltaFallback = await resolveDeltaOfflineFallback<T>(activeScopeKey, path);
    if (deltaFallback) {
      return deltaFallback;
    }
    throw new ApiError(
      'أنت غير متصل بالإنترنت ولم يتم حفظ هذه الصفحة محلياً بعد.',
      0,
      'Offline and no cached data available'
    );
  }

  const headers = new Headers(options.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (canCache && cachedEntry?.etag && !headers.has('If-None-Match')) {
    headers.set('If-None-Match', cachedEntry.etag);
  }

  let res: Response;
  try {
    res = await fetch(resolveApiUrl(path), { ...options, headers });
  } catch (networkErr) {
    if (canCache && activeScopeKey) {
      if (cachedEntry) return cachedEntry.data;
      const deltaFallback = await resolveDeltaOfflineFallback<T>(activeScopeKey, path);
      if (deltaFallback) return deltaFallback;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError(
        'تعذر الاتصال بالخادم: الجهاز غير متصل بالإنترنت حالياً.',
        0,
        'Network offline'
      );
    }
    throw networkErr;
  }

  if (res.status === 304 && cachedEntry) {
    return cachedEntry.data;
  }

  const contentType = res.headers.get('Content-Type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      throw new ApiError(data.error || 'حدث خطأ في الطلب', res.status, data.errorEn);
    }
    if (canCache && activeScopeKey) {
      const etag = res.headers.get('ETag') || undefined;
      void saveOfflineDataset(activeScopeKey, cacheDatasetName, data, etag);
    }
    return data as T;
  }

  if (!res.ok) {
    if (res.status === 405) {
      throw new ApiError(
        'تعذر تنفيذ الطلب (HTTP 405): مسار /api/* لم يصل إلى Cloudflare Worker. تأكد من تفعيل run_worker_first = ["/api/*"] ونشر الـ Worker.',
        405,
        'HTTP 405 Method Not Allowed'
      );
    }
    throw new ApiError(`HTTP ${res.status}`, res.status);
  }

  if (path.startsWith('/api/') && contentType.includes('text/html')) {
    throw new ApiError(
      'تعذر الوصول إلى واجهة برمجة التطبيقات (/api/*): أعاد الخادم صفحة HTML بدلاً من JSON.',
      502,
      'Unexpected HTML response for API route'
    );
  }

  return (await res.text()) as unknown as T;
}

export async function apiMutateWithOutbox<T = unknown>(params: {
  path: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
}): Promise<{ queued: boolean; data?: T }> {
  const payload =
    params.body && typeof params.body === 'object' && params.idempotencyKey
      ? { ...(params.body as Record<string, unknown>), idempotencyKey: params.idempotencyKey }
      : params.body;

  const queueLocally = async () => {
    if (!activeScopeKey) {
      throw new ApiError('لا يمكن الحفظ دون اتصال قبل تسجيل الدخول.', 0, 'Offline scope missing');
    }
    await enqueueOutboxMutation({
      scopeKey: activeScopeKey,
      method: params.method,
      path: params.path,
      body: params.body,
      idempotencyKey: params.idempotencyKey,
    });
    return { queued: true };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return queueLocally();
  }

  try {
    const data = await apiFetch<T>(params.path, {
      method: params.method,
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
    });
    return { queued: false, data };
  } catch (err) {
    if (err instanceof ApiError && err.status > 0) {
      throw err;
    }
    return queueLocally();
  }
}

export type R2UploadCategory =
  | 'school_branding'
  | 'student_photo'
  | 'homework_attachment'
  | 'announcement_attachment'
  | 'document'
  | 'general';

/**
 * Compress & convert photos/images to WebP client-side to minimize mobile upload data and R2 footprint
 */
export async function optimizeUploadFile(file: File, category?: R2UploadCategory): Promise<File> {
  if (typeof document === 'undefined') return file;
  const isCompressibleImage =
    file.type === 'image/jpeg' || file.type === 'image/png' || (file.type === 'image/webp' && file.size > 400_000);
  if (!isCompressibleImage) return file;

  try {
    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = bitmapUrl;
      });

      const maxDim =
        category === 'student_photo' || category === 'school_branding' ? 720 : 1600;
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const webpBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.82)
      );

      if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size < file.size) {
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload';
        return new File([webpBlob], `${baseName}.webp`, { type: 'image/webp' });
      }
      return file;
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  } catch {
    return file;
  }
}

export async function uploadFileToR2(
  file: File,
  options?: { category?: R2UploadCategory; studentId?: number }
): Promise<{ key: string; url: string; name: string }> {
  const optimizedFile = await optimizeUploadFile(file, options?.category);
  const form = new FormData();
  form.append('file', optimizedFile);
  if (options?.category) form.append('category', options.category);
  if (options?.studentId) form.append('studentId', String(options.studentId));
  return apiFetch<{ key: string; url: string; name: string }>('/api/files/upload', {
    method: 'POST',
    body: form,
  });
}

export async function fetchProtectedBlobUrl(url: string): Promise<string> {
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(resolveApiUrl(url), { headers });
  if (!res.ok) throw new Error('Failed to load file');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
