import type { WorkerEnv } from '../types';

const RATE_LIMIT_WINDOW_SECONDS = 15 * 60; // 15 minutes
const SCHOOL_CONFIG_CACHE_KEY = 'cache:school_config:v1';
const SCHOOL_CONFIG_TTL_SECONDS = 300; // 5 minutes

interface RateLimitState {
  count: number;
  firstAttemptAt: number;
}

export async function checkAuthRateLimit(
  env: WorkerEnv,
  scope: 'login' | 'otp' | 'reset_req',
  identifier: string,
  maxAttempts = 10
): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  if (!env.KV || !identifier) {
    return { blocked: false, retryAfterSeconds: 0 };
  }
  const key = `rl:${scope}:${identifier}`;
  try {
    const state = await env.KV.get<RateLimitState>(key, 'json');
    if (!state || state.count < maxAttempts) {
      return { blocked: false, retryAfterSeconds: 0 };
    }
    const elapsedSec = Math.floor((Date.now() - state.firstAttemptAt) / 1000);
    const remaining = Math.max(60, RATE_LIMIT_WINDOW_SECONDS - elapsedSec);
    return { blocked: true, retryAfterSeconds: remaining };
  } catch {
    return { blocked: false, retryAfterSeconds: 0 };
  }
}

export async function recordAuthFailure(
  env: WorkerEnv,
  scope: 'login' | 'otp' | 'reset_req',
  identifier: string
): Promise<void> {
  if (!env.KV || !identifier) return;
  const key = `rl:${scope}:${identifier}`;
  try {
    const existing = await env.KV.get<RateLimitState>(key, 'json');
    const next: RateLimitState = existing
      ? { count: existing.count + 1, firstAttemptAt: existing.firstAttemptAt }
      : { count: 1, firstAttemptAt: Date.now() };
    await env.KV.put(key, JSON.stringify(next), { expirationTtl: RATE_LIMIT_WINDOW_SECONDS });
  } catch {
    // Non-blocking KV failure
  }
}

export async function clearAuthFailure(
  env: WorkerEnv,
  scope: 'login' | 'otp' | 'reset_req',
  identifier: string
): Promise<void> {
  if (!env.KV || !identifier) return;
  try {
    await env.KV.delete(`rl:${scope}:${identifier}`);
  } catch {
    // Non-blocking KV failure
  }
}

export async function getCachedSchoolConfig<T>(env: WorkerEnv): Promise<T | null> {
  if (!env.KV) return null;
  try {
    return await env.KV.get<T>(SCHOOL_CONFIG_CACHE_KEY, 'json');
  } catch {
    return null;
  }
}

export async function setCachedSchoolConfig(env: WorkerEnv, school: unknown): Promise<void> {
  if (!env.KV || !school) return;
  try {
    await env.KV.put(SCHOOL_CONFIG_CACHE_KEY, JSON.stringify(school), {
      expirationTtl: SCHOOL_CONFIG_TTL_SECONDS,
    });
  } catch {
    // Non-blocking KV failure
  }
}

export async function invalidateSchoolConfigCache(env: WorkerEnv): Promise<void> {
  if (!env.KV) return;
  try {
    await env.KV.delete(SCHOOL_CONFIG_CACHE_KEY);
  } catch {
    // Non-blocking KV failure
  }
}
