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

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('Content-Type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      throw new ApiError(data.error || 'حدث خطأ في الطلب', res.status, data.errorEn);
    }
    return data as T;
  }

  if (!res.ok) {
    throw new ApiError(`HTTP ${res.status}`, res.status);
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
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error('Failed to load file');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
