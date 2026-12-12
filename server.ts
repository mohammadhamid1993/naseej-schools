import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer as createViteServer } from 'vite';
import workerApp from './worker/src/index';
import type { D1Database, D1PreparedStatement, R2Bucket, WorkerEnv } from './worker/src/types';

const DATA_DIR = path.resolve(process.cwd(), '.naseej-data');
const DB_PATH = path.join(DATA_DIR, 'd1-local.sqlite');
const R2_DIR = path.join(DATA_DIR, 'r2');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(R2_DIR, { recursive: true });

const sqlite = new DatabaseSync(DB_PATH);
sqlite.exec('PRAGMA journal_mode = WAL;');
sqlite.exec('PRAGMA foreign_keys = ON;');

// Run initial Cloudflare D1 migration cleanly
const migrationPath = path.resolve(process.cwd(), 'worker/migrations/0001_initial.sql');
if (fs.existsSync(migrationPath)) {
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  sqlite.exec(migrationSql);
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

const workerEnv: WorkerEnv = {
  DB: createD1Adapter(sqlite),
  STORAGE: createR2Adapter(),
  SESSION_SECRET: process.env.SESSION_SECRET,
  SCHOOL_INSTANCE_CODE: process.env.SCHOOL_INSTANCE_CODE || 'AL_MUMAYIZEEN_01',
  WHATSAPP_CLOUD_API_TOKEN: process.env.WHATSAPP_CLOUD_API_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
  WHATSAPP_TEMPLATE_NAME: process.env.WHATSAPP_TEMPLATE_NAME,
  BACKUP_ENCRYPTION_KEY: process.env.BACKUP_ENCRYPTION_KEY,
};

async function startServer() {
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
