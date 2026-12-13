import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer as createViteServer } from 'vite';
import workerApp from './worker/src/index';
import { generateVapidKeyPair } from './worker/src/lib/webpush';
import type { D1Database, D1PreparedStatement, KVNamespace, R2Bucket, WorkerEnv } from './worker/src/types';

const DATA_DIR = path.resolve(process.cwd(), '.naseej-data');
const DB_PATH = path.join(DATA_DIR, 'd1-local.sqlite');
const R2_DIR = path.join(DATA_DIR, 'r2');
const KV_PATH = path.join(DATA_DIR, 'kv-local.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(R2_DIR, { recursive: true });

const sqlite = new DatabaseSync(DB_PATH);
sqlite.exec('PRAGMA journal_mode = WAL;');
sqlite.exec('PRAGMA foreign_keys = ON;');

// Run ordered Cloudflare D1 migrations cleanly (and safely upgrade empty/legacy preview schema if needed)
const migrationsDir = path.resolve(process.cwd(), 'worker/migrations');
if (fs.existsSync(migrationsDir)) {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    sqlite.exec(sql);
  }
}

// Ensure preview SQLite tables also include new r2_objects_meta / backups columns if an earlier d1-local.sqlite existed
try {
  const r2Cols = (sqlite.prepare(`PRAGMA table_info(r2_objects_meta)`).all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!r2Cols.includes('category')) {
    sqlite.exec(`ALTER TABLE r2_objects_meta ADD COLUMN category TEXT NOT NULL DEFAULT 'general'`);
  }
  if (!r2Cols.includes('visibility')) {
    sqlite.exec(
      `ALTER TABLE r2_objects_meta ADD COLUMN visibility TEXT NOT NULL CHECK (visibility IN ('private', 'public_branding')) DEFAULT 'private'`
    );
  }
  if (!r2Cols.includes('student_id')) {
    sqlite.exec(`ALTER TABLE r2_objects_meta ADD COLUMN student_id INTEGER REFERENCES students(id) ON DELETE SET NULL`);
  }
  const bkpCols = (sqlite.prepare(`PRAGMA table_info(backups)`).all() as Array<{ name: string }>).map((c) => c.name);
  if (!bkpCols.includes('is_encrypted')) {
    sqlite.exec(`ALTER TABLE backups ADD COLUMN is_encrypted INTEGER NOT NULL DEFAULT 0`);
  }
  sqlite.exec(`UPDATE school_config SET logo_url = '/assets/aistudio/______________________________0412d92a.png' WHERE logo_url = '' OR logo_url LIKE '%school_crest_logo%' OR logo_url = '/src/assets/images/school_crest_logo_1797030465136.jpg'`);
} catch {
  // Ignore if fresh DB already created full schema
}

function normalizeParam(val: unknown): null | number | string | Uint8Array {
  if (val === undefined || val === null) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number' || typeof val === 'string' || val instanceof Uint8Array) return val;
  return String(val);
}

function createD1Adapter(db: DatabaseSync): D1Database {
  const makeStatement = (query: string, boundValues: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStatement(query, values.map(normalizeParam));
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = db.prepare(query);
      const row = stmt.get(...(boundValues as any[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async run() {
      const stmt = db.prepare(query);
      const info = stmt.run(...(boundValues as any[]));
      return {
        success: true,
        meta: {
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changes: Number(info.changes ?? 0),
        },
      };
    },
    async all<T = Record<string, unknown>>() {
      const stmt = db.prepare(query);
      const rows = stmt.all(...(boundValues as any[])) as T[];
      return { results: rows, success: true };
    },
  });

  return {
    prepare(query: string) {
      return makeStatement(query);
    },
    async batch(statements: D1PreparedStatement[]) {
      const results = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      return results;
    },
    async exec(query: string) {
      db.exec(query);
      return { ok: true };
    },
  };
}

function safeR2Path(key: string): string {
  const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolved = path.resolve(R2_DIR, normalized);
  if (!resolved.startsWith(R2_DIR + path.sep)) {
    throw new Error('Invalid R2 key path');
  }
  return resolved;
}

function createR2Adapter(): R2Bucket {
  return {
    async get(key: string) {
      const filePath = safeR2Path(key);
      if (!fs.existsSync(filePath)) return null;
      const buf = fs.readFileSync(filePath);
      const metaPath = `${filePath}.meta.json`;
      const meta = fs.existsSync(metaPath)
        ? (JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { contentType?: string })
        : {};
      return {
        size: buf.byteLength,
        httpMetadata: { contentType: meta.contentType },
        async arrayBuffer() {
          return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        },
        async text() {
          return buf.toString('utf-8');
        },
      };
    },
    async put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }) {
      const filePath = safeR2Path(key);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const data =
        typeof value === 'string'
          ? Buffer.from(value, 'utf-8')
          : value instanceof Uint8Array
            ? Buffer.from(value)
            : Buffer.from(new Uint8Array(value));
      fs.writeFileSync(filePath, data);
      fs.writeFileSync(
        `${filePath}.meta.json`,
        JSON.stringify({ contentType: options?.httpMetadata?.contentType || 'application/octet-stream' })
      );
    },
    async delete(key: string) {
      const filePath = safeR2Path(key);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      if (fs.existsSync(`${filePath}.meta.json`)) fs.unlinkSync(`${filePath}.meta.json`);
    },
    async list(options?: { prefix?: string }) {
      const objects: Array<{ key: string; size: number }> = [];
      const walk = (dir: string) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (!entry.name.endsWith('.meta.json')) {
            const rel = path.relative(R2_DIR, full).split(path.sep).join('/');
            if (!options?.prefix || rel.startsWith(options.prefix)) {
              objects.push({ key: rel, size: fs.statSync(full).size });
            }
          }
        }
      };
      walk(R2_DIR);
      return { objects };
    },
  };
}

function createKVAdapter(): KVNamespace {
  const readStore = (): Record<string, { value: string; expiresAt?: number }> => {
    try {
      if (!fs.existsSync(KV_PATH)) return {};
      return JSON.parse(fs.readFileSync(KV_PATH, 'utf-8')) as Record<string, { value: string; expiresAt?: number }>;
    } catch {
      return {};
    }
  };
  const writeStore = (store: Record<string, { value: string; expiresAt?: number }>) => {
    fs.writeFileSync(KV_PATH, JSON.stringify(store));
  };

  return {
    async get<T = unknown>(key: string, type?: 'json'): Promise<any> {
      const store = readStore();
      const entry = store[key];
      if (!entry) return null;
      if (entry.expiresAt && entry.expiresAt <= Date.now()) {
        delete store[key];
        writeStore(store);
        return null;
      }
      if (type === 'json') {
        try {
          return JSON.parse(entry.value) as T;
        } catch {
          return null;
        }
      }
      return entry.value;
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      const store = readStore();
      store[key] = {
        value,
        expiresAt: options?.expirationTtl ? Date.now() + options.expirationTtl * 1000 : undefined,
      };
      writeStore(store);
    },
    async delete(key: string) {
      const store = readStore();
      if (key in store) {
        delete store[key];
        writeStore(store);
      }
    },
  };
}

const VAPID_DEV_PATH = path.join(DATA_DIR, 'vapid-dev.json');
async function loadOrInitDevVapid(): Promise<{ publicKey?: string; privateKey?: string }> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  try {
    if (fs.existsSync(VAPID_DEV_PATH)) {
      return JSON.parse(fs.readFileSync(VAPID_DEV_PATH, 'utf-8')) as { publicKey: string; privateKey: string };
    }
    const kp = await generateVapidKeyPair();
    fs.writeFileSync(VAPID_DEV_PATH, JSON.stringify(kp));
    return kp;
  } catch {
    return {};
  }
}

const workerEnv: WorkerEnv = {
  DB: createD1Adapter(sqlite),
  BUCKET: createR2Adapter(),
  KV: createKVAdapter(),
  SESSION_SECRET: process.env.SESSION_SECRET,
  SCHOOL_INSTANCE_CODE: process.env.SCHOOL_INSTANCE_CODE || 'AL_MUMAYIZEEN_01',
  BACKUP_ENCRYPTION_KEY: process.env.BACKUP_ENCRYPTION_KEY,
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || 'mailto:admin@naseej-schools.iq',
};

async function startServer() {
  const devVapid = await loadOrInitDevVapid();
  if (!workerEnv.VAPID_PUBLIC_KEY && devVapid.publicKey) {
    workerEnv.VAPID_PUBLIC_KEY = devVapid.publicKey;
    workerEnv.VAPID_PRIVATE_KEY = devVapid.privateKey;
  }
  const app = express();
  app.set('trust proxy', 1);

  // Forward all /api/* requests directly to the Cloudflare Worker fetch handler
  app.use('/api', express.raw({ type: '*/*', limit: '15mb' }), async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || 'localhost:3000';
      const fullUrl = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }

      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const bodyBuffer = hasBody && Buffer.isBuffer(req.body) ? req.body : undefined;

      const webReq = new Request(fullUrl, {
        method: req.method,
        headers,
        body: bodyBuffer as BodyInit | undefined,
      });

      const webRes = await workerApp.fetch(webReq, workerEnv);
      res.status(webRes.status);
      webRes.headers.forEach((val, key) => {
        res.setHeader(key, val);
      });
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.send(buf);
    } catch (err) {
      console.error('Worker Bridge Error:', err);
      res.status(500).json({ error: 'خطأ في خادم المعاينة المحلي' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NASEEJ Schools (Al Mumayizeen) running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
