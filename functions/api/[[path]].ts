import workerApp from '../../worker/src/index';
import type { WorkerEnv } from '../../worker/src/types';

interface PagesWorkerBinding {
  fetch(request: Request): Promise<Response>;
}

interface PagesFunctionEnv extends Partial<WorkerEnv> {
  API_WORKER?: PagesWorkerBinding;
  WORKER_API_URL?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: PagesFunctionEnv;
}

function isAllowedUpstreamUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const { request, env } = context;

  // 1. Preferred: Service Binding to the dedicated school Cloudflare Worker (API_WORKER)
  if (env.API_WORKER) {
    return env.API_WORKER.fetch(request);
  }

  // 2. Direct D1 + R2 bindings configured on Cloudflare Pages project
  if (env.DB && env.BUCKET) {
    return workerApp.fetch(request, env as WorkerEnv);
  }

  // 3. Explicit upstream Worker URL configured via Pages environment variable (WORKER_API_URL)
  if (env.WORKER_API_URL) {
    const upstreamBase = isAllowedUpstreamUrl(env.WORKER_API_URL);
    if (!upstreamBase) {
      return new Response(
        JSON.stringify({
          error: 'عنوان WORKER_API_URL غير صالح',
          errorEn: 'Invalid WORKER_API_URL configuration',
        }),
        { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    const incomingUrl = new URL(request.url);
    const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, upstreamBase);
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const body = hasBody ? await request.arrayBuffer() : undefined;

    const forwarded = new Request(targetUrl.toString(), {
      method: request.method,
      headers: request.headers,
      body,
    });
    return fetch(forwarded);
  }

  return new Response(
    JSON.stringify({
      error:
        'مسار /api/* وصل إلى Cloudflare Pages ولكن لم يتم ربط Worker أو قاعدة البيانات بعد. أضف Service Binding باسم API_WORKER أو اربط DB وBUCKET أو WORKER_API_URL في إعدادات Pages.',
      errorEn:
        'Pages /api/* function reached, but API_WORKER service binding, DB/BUCKET bindings, or WORKER_API_URL is not configured.',
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}
