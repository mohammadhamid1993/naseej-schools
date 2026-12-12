import type { AuthUser } from '../../shared/types';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<{ success: boolean; meta: { last_row_id: number; changes: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<unknown[]>;
  exec(query: string): Promise<unknown>;
}

export interface R2ObjectBody {
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
  httpMetadata?: { contentType?: string };
  size: number;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string }): Promise<{ objects: Array<{ key: string; size: number }> }>;
}

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  get<T = unknown>(key: string, type: 'json'): Promise<T | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  DB: D1Database;
  BUCKET: R2Bucket;
  KV?: KVNamespace;
  ASSETS?: AssetsFetcher;
  SESSION_SECRET?: string;
  SCHOOL_INSTANCE_CODE?: string;
  BACKUP_ENCRYPTION_KEY?: string;
  ALLOWED_ORIGINS?: string;
}

export interface RequestContext {
  env: WorkerEnv;
  user: AuthUser | null;
}

export function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function errorResponse(messageAr: string, messageEn: string, status = 400): Response {
  return jsonResponse({ error: messageAr, errorEn: messageEn }, status);
}

export function methodNotAllowedResponse(allowedMethods: string[]): Response {
  return jsonResponse(
    {
      error: `طريقة الطلب غير مدعومة لهذا المسار. الطرق المسموحة: ${allowedMethods.join(', ')}`,
      errorEn: `Method not allowed. Allowed: ${allowedMethods.join(', ')}`,
    },
    405,
    { Allow: allowedMethods.join(', ') }
  );
}

