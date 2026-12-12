import type { WorkerEnv } from '../types';

const encoder = new TextEncoder();

export interface WebPushPayload {
  title: string;
  body: string;
  category?: string;
  section?: string;
  url?: string;
  tag?: string;
  relatedId?: number | null;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
}

export interface StoredPushSubscription {
  id: number;
  userId: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function isVapidConfigured(env: WorkerEnv): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY?.trim() && env.VAPID_PRIVATE_KEY?.trim());
}

export async function generateVapidKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
  const jwkPriv = (await crypto.subtle.exportKey('jwk', keyPair.privateKey)) as { d?: string };
  if (!jwkPriv.d) {
    throw new Error('Failed to export VAPID private key');
  }
  return {
    publicKey: base64UrlEncode(rawPub),
    privateKey: jwkPriv.d,
  };
}

async function importVapidPrivateKey(publicKeyB64: string, privateKeyB64: string): Promise<CryptoKey> {
  const trimmedPriv = privateKeyB64.trim();
  if (trimmedPriv.startsWith('{')) {
    const parsed = JSON.parse(trimmedPriv) as JsonWebKey;
    return crypto.subtle.importKey('jwk', parsed, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  const pubBytes = base64UrlDecode(publicKeyB64.trim());
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID_PUBLIC_KEY format (expected 65-byte uncompressed P-256 point)');
  }
  const x = base64UrlEncode(pubBytes.slice(1, 33));
  const y = base64UrlEncode(pubBytes.slice(33, 65));
  const d = trimmedPriv.replace(/=+$/g, '');
  return crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
}

export async function buildVapidHeaders(
  endpoint: string,
  vapidPublicKey: string,
  vapidPrivateKey: string,
  subject?: string
): Promise<{ Authorization: string }> {
  const parsedUrl = new URL(endpoint);
  const aud = parsedUrl.origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const sub = subject?.trim() || 'mailto:admin@naseej-schools.iq';

  const headerSegment = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payloadSegment = base64UrlEncode(encoder.encode(JSON.stringify({ aud, exp, sub })));
  const unsignedToken = `${headerSegment}.${payloadSegment}`;

  const signingKey = await importVapidPrivateKey(vapidPublicKey, vapidPrivateKey);
  const sigBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    encoder.encode(unsignedToken)
  );
  const jwt = `${unsignedToken}.${base64UrlEncode(new Uint8Array(sigBuf))}`;

  return {
    Authorization: `vapid t=${jwt}, k=${vapidPublicKey.trim()}`,
  };
}

async function hkdfDeriveBytes(
  ikmBytes: Uint8Array,
  saltBytes: Uint8Array,
  infoBytes: Uint8Array,
  lengthBytes: number
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey('raw', ikmBytes as BufferSource, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: saltBytes as BufferSource,
      info: infoBytes as BufferSource,
    },
    keyMaterial,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}

/**
 * RFC 8291 (aes128gcm) Web Push Payload Encryption using standard Web Crypto
 */
export async function encryptWebPushPayload(
  payloadJson: string,
  p256dhB64: string,
  authB64: string
): Promise<Uint8Array> {
  const uaPublicBytes = base64UrlDecode(p256dhB64.trim());
  const authSecretBytes = base64UrlDecode(authB64.trim());
  if (uaPublicBytes.length !== 65 || uaPublicBytes[0] !== 0x04) {
    throw new Error('Invalid subscriber p256dh public key');
  }
  if (authSecretBytes.length < 12) {
    throw new Error('Invalid subscriber auth secret');
  }

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    uaPublicBytes as BufferSource,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey));
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaPublicKey }, asKeyPair.privateKey, 256)
  );

  const keyInfo = concatBytes(
    encoder.encode('WebPush: info\0'),
    uaPublicBytes,
    asPublicBytes
  );
  const ikm = await hkdfDeriveBytes(ecdhSecret, authSecretBytes, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cekBytes = await hkdfDeriveBytes(ikm, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonceBytes = await hkdfDeriveBytes(ikm, salt, encoder.encode('Content-Encoding: nonce\0'), 12);

  const cek = await crypto.subtle.importKey('raw', cekBytes as BufferSource, 'AES-GCM', false, ['encrypt']);
  const plaintext = concatBytes(encoder.encode(payloadJson), new Uint8Array([0x02]));

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonceBytes as BufferSource, tagLength: 128 },
      cek,
      plaintext as BufferSource
    )
  );

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const idlen = new Uint8Array([asPublicBytes.length]);

  return concatBytes(salt, rs, idlen, asPublicBytes, ciphertext);
}

export interface PushDispatchResult {
  subscriptionId: number;
  ok: boolean;
  status?: number;
  deactivated?: boolean;
  error?: string;
}

export async function sendWebPushToSubscription(
  env: WorkerEnv,
  sub: StoredPushSubscription,
  payload: WebPushPayload
): Promise<PushDispatchResult> {
  if (!isVapidConfigured(env)) {
    return { subscriptionId: sub.id, ok: false, error: 'VAPID keys not configured' };
  }
  if (!sub.endpoint.startsWith('https://')) {
    return { subscriptionId: sub.id, ok: false, error: 'Invalid push endpoint scheme' };
  }

  try {
    const vapidHeaders = await buildVapidHeaders(
      sub.endpoint,
      env.VAPID_PUBLIC_KEY!,
      env.VAPID_PRIVATE_KEY!,
      env.VAPID_SUBJECT
    );
    const bodyBytes = await encryptWebPushPayload(JSON.stringify(payload), sub.p256dh, sub.auth);

    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapidHeaders.Authorization,
        TTL: '86400',
        Urgency: payload.urgency ?? 'normal',
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
      },
      body: bodyBytes as BodyInit,
    });

    if (res.status === 404 || res.status === 410) {
      await env.DB.prepare(
        `UPDATE push_subscriptions SET is_active = 0, last_error = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(`HTTP ${res.status} expired subscription`, sub.id)
        .run();
      return { subscriptionId: sub.id, ok: false, status: res.status, deactivated: true };
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const reason = `HTTP ${res.status} ${errText.slice(0, 120)}`.trim();
      await env.DB.prepare(
        `UPDATE push_subscriptions SET last_error = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(reason, sub.id)
        .run();
      return { subscriptionId: sub.id, ok: false, status: res.status, error: reason };
    }

    await env.DB.prepare(
      `UPDATE push_subscriptions SET last_error = '', updated_at = datetime('now') WHERE id = ?`
    )
      .bind(sub.id)
      .run();
    return { subscriptionId: sub.id, ok: true, status: res.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Push dispatch failed';
    await env.DB.prepare(
      `UPDATE push_subscriptions SET last_error = ?, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(message.slice(0, 180), sub.id)
      .run()
      .catch(() => {});
    return { subscriptionId: sub.id, ok: false, error: message };
  }
}

export async function dispatchPushToUser(
  env: WorkerEnv,
  userId: number,
  payload: WebPushPayload,
  dedupeKey?: string
): Promise<PushDispatchResult[]> {
  if (!isVapidConfigured(env)) return [];

  if (dedupeKey) {
    const dedupeRes = await env.DB.prepare(
      `INSERT OR IGNORE INTO push_delivery_dedupe (dedupe_key, user_id) VALUES (?, ?)`
    )
      .bind(`${dedupeKey}:u${userId}`, userId)
      .run();
    if (!dedupeRes.meta.changes) {
      return [];
    }
  }

  const subs = await env.DB.prepare(
    `SELECT id, user_id as userId, endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE user_id = ? AND is_active = 1`
  )
    .bind(userId)
    .all<StoredPushSubscription>();

  if (subs.results.length === 0) return [];

  const results = await Promise.all(
    subs.results.map((sub) => sendWebPushToSubscription(env, sub, payload))
  );
  return results;
}
