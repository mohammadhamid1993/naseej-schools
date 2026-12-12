let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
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

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(resolveApiUrl(path), { ...options, headers });
  const contentType = res.headers.get('Content-Type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      throw new ApiError(data.error || 'حدث خطأ في الطلب', res.status, data.errorEn);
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

export type R2UploadCategory =
  | 'school_branding'
  | 'student_photo'
  | 'homework_attachment'
  | 'announcement_attachment'
  | 'document'
  | 'general';

export async function uploadFileToR2(
  file: File,
  options?: { category?: R2UploadCategory; studentId?: number }
): Promise<{ key: string; url: string; name: string }> {
  const form = new FormData();
  form.append('file', file);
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
