// Pure Web Crypto Web Push implementation (RFC 8291 aes128gcm + RFC 8292 VAPID)
// Zero Node-only dependencies — works identically on Cloudflare Workers and Node 24.

import type { PartnerRole } from '../shared/types.js';
import type { StorageAdapter } from './storage.js';

export interface StoredVapidKeys {
  publicKey: string; // base64url uncompressed 65-byte EC P-256 public key
  privateJwk: JsonWebKey;
}

function b64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export async function ensureVapidKeys(storage: StorageAdapter): Promise<StoredVapidKeys> {
  const raw = await storage.getMeta('vapid_keys');
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<StoredVapidKeys>;
      if (parsed.publicKey && parsed.privateJwk && parsed.privateJwk.d) {
        return parsed as StoredVapidKeys;
      }
    } catch {
      // regenerate below
    }
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
  const privateJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const stored: StoredVapidKeys = {
    publicKey: b64UrlEncode(rawPub),
    privateJwk
  };
  await storage.setMeta('vapid_keys', JSON.stringify(stored));
  return stored;
}

async function createVapidJwt(audience: string, subject: string, keys: StoredVapidKeys): Promise<string> {
  const enc = new TextEncoder();
  const header = b64UrlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const claims = b64UrlEncode(enc.encode(JSON.stringify({ aud: audience, exp, sub: subject })));
  const unsigned = `${header}.${claims}`;

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    keys.privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  // Web Crypto ECDSA returns IEEE P1363 raw (r || s, 64 bytes), which is exactly what JWS ES256 requires
  const sigBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    enc.encode(unsigned)
  );
  return `${unsigned}.${b64UrlEncode(new Uint8Array(sigBuf))}`;
}

async function hkdfExtractAndExpand(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const prkKey = await crypto.subtle.importKey('raw', salt.buffer as ArrayBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign'
  ]);
  const prk = new Uint8Array(await crypto.subtle.sign('HMAC', prkKey, ikm.buffer as ArrayBuffer));

  const expandKey = await crypto.subtle.importKey('raw', prk.buffer as ArrayBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign'
  ]);
  const t1Input = concatBytes(info, new Uint8Array([1]));
  const okm = new Uint8Array(await crypto.subtle.sign('HMAC', expandKey, t1Input.buffer as ArrayBuffer));
  return okm.slice(0, length);
}

// RFC 8291 aes128gcm content encryption
export async function encryptPushPayload(
  plaintext: Uint8Array,
  userPublicKeyB64: string,
  userAuthB64: string
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const uaPublicBytes = b64UrlDecode(userPublicKeyB64);
  const authSecret = b64UrlDecode(userAuthB64);

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    uaPublicBytes.buffer as ArrayBuffer,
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

  // IKM = HKDF(salt=auth_secret, ikm=ecdh_secret, info="WebPush: info\0" || ua_public || as_public, L=32)
  const keyInfo = concatBytes(enc.encode('WebPush: info\0'), uaPublicBytes, asPublicBytes);
  const ikm = await hkdfExtractAndExpand(authSecret, ecdhSecret, keyInfo, 32);

  // Content encryption key (16 bytes) and nonce (12 bytes)
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cekInfo = enc.encode('Content-Encoding: aes128gcm\0');
  const nonceInfo = enc.encode('Content-Encoding: nonce\0');
  const cek = await hkdfExtractAndExpand(salt, ikm, cekInfo, 16);
  const nonce = await hkdfExtractAndExpand(salt, ikm, nonceInfo, 12);

  // Record payload = plaintext || 0x02 (final delimiter)
  const paddedPlaintext = concatBytes(plaintext, new Uint8Array([2]));

  const aesKey = await crypto.subtle.importKey('raw', cek.buffer as ArrayBuffer, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce.buffer as ArrayBuffer }, aesKey, paddedPlaintext.buffer as ArrayBuffer)
  );

  // RFC 8188 aes128gcm header: salt(16) || rs(4, big-endian 4096) || idlen(1, 65) || keyid(65)
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const idLen = new Uint8Array([asPublicBytes.length]);
  return concatBytes(salt, rs, idLen, asPublicBytes, ciphertext);
}

interface PushSubPayload {
  endpoint: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

export interface WechatPushConfig {
  provider: 'pushplus' | 'serverchan';
  token: string;
}

export async function getWechatPushConfig(storage: StorageAdapter, role: PartnerRole): Promise<WechatPushConfig | null> {
  const raw = await storage.getMeta(`wechat_push_${role}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WechatPushConfig>;
    if ((parsed.provider === 'pushplus' || parsed.provider === 'serverchan') && parsed.token?.trim()) {
      return { provider: parsed.provider, token: parsed.token.trim() };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveWechatPushConfig(
  storage: StorageAdapter,
  role: PartnerRole,
  config: WechatPushConfig | null
): Promise<void> {
  if (!config || !config.token.trim()) {
    await storage.setMeta(`wechat_push_${role}`, '');
    return;
  }
  await storage.setMeta(
    `wechat_push_${role}`,
    JSON.stringify({ provider: config.provider, token: config.token.trim() })
  );
}

export async function sendWechatPush(
  storage: StorageAdapter,
  targetRole: PartnerRole,
  payload: { title: string; body: string; url?: string }
): Promise<{ sent: boolean; error?: string }> {
  const cfg = await getWechatPushConfig(storage, targetRole);
  if (!cfg) return { sent: false };

  try {
    if (cfg.provider === 'pushplus') {
      const content = `${payload.body}<br/><br/><a href="https://hhzls.icu">👉 点击打开 Sweet 小屋</a>`;
      const res = await fetch('https://www.pushplus.plus/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cfg.token,
          title: payload.title,
          content,
          template: 'html'
        })
      });
      const json = (await res.json().catch(() => ({}))) as { code?: number; msg?: string };
      if (res.ok && json.code === 200) return { sent: true };
      return { sent: false, error: json.msg || `HTTP ${res.status}` };
    } else {
      const desp = `${payload.body}\n\n[👉 点击打开 Sweet 小屋](https://hhzls.icu)`;
      const res = await fetch(`https://sctapi.ftqq.com/${encodeURIComponent(cfg.token)}.send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          desp
        })
      });
      const json = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
      if (res.ok && json.code === 0) return { sent: true };
      return { sent: false, error: json.message || `HTTP ${res.status}` };
    }
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : '网络请求失败' };
  }
}

export async function sendWebPushNotification(
  storage: StorageAdapter,
  targetRole: PartnerRole,
  payload: { title: string; body: string; url?: string }
): Promise<{ sent: number; failed: number; wechatSent: boolean; wechatError?: string }> {
  let sent = 0;
  let failed = 0;

  const wechatPromise = sendWechatPush(storage, targetRole, payload);

  try {
    const keys = await ensureVapidKeys(storage);
    const subs = await storage.listPushSubscriptions(targetRole);
    if (subs.length > 0) {
      const plaintext = new TextEncoder().encode(JSON.stringify(payload));

      await Promise.all(
        subs.map(async (item) => {
          try {
            const sub = JSON.parse(item.subJson) as PushSubPayload;
            if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return;

            const endpointUrl = new URL(sub.endpoint);
            const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
            const jwt = await createVapidJwt(audience, 'mailto:sweet@hhzls.icu', keys);
            const encrypted = await encryptPushPayload(plaintext, sub.keys.p256dh, sub.keys.auth);

            const res = await fetch(sub.endpoint, {
              method: 'POST',
              headers: {
                Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
                'Content-Encoding': 'aes128gcm',
                'Content-Type': 'application/octet-stream',
                TTL: '86400',
                Urgency: 'high'
              },
              body: encrypted.buffer as ArrayBuffer
            });

            if (res.ok) {
              sent += 1;
            } else {
              failed += 1;
              if (res.status === 404 || res.status === 410) {
                await storage.deletePushSubscription(item.endpoint);
              }
            }
          } catch {
            failed += 1;
          }
        })
      );
    }
  } catch {
    // Non-fatal
  }

  const wechatRes = await wechatPromise;
  return { sent, failed, wechatSent: wechatRes.sent, wechatError: wechatRes.error };
}
