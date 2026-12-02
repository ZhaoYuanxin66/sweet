import webpush from 'web-push';
import type { PartnerRole } from '../shared/types.js';
import type { StorageAdapter } from './storage.js';

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

export async function ensureVapidKeys(storage: StorageAdapter): Promise<VapidKeys> {
  const raw = await storage.getMeta('vapid_keys');
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as VapidKeys;
      if (parsed.publicKey && parsed.privateKey) return parsed;
    } catch {
      // regenerate below
    }
  }
  const generated = webpush.generateVAPIDKeys();
  await storage.setMeta('vapid_keys', JSON.stringify(generated));
  return generated;
}

export async function sendNodeWebPush(
  storage: StorageAdapter,
  targetRole: PartnerRole,
  payload: { title: string; body: string; url?: string }
): Promise<void> {
  try {
    const keys = await ensureVapidKeys(storage);
    webpush.setVapidDetails('mailto:sweet@couple.local', keys.publicKey, keys.privateKey);
    const subs = await storage.listPushSubscriptions(targetRole);
    await Promise.all(
      subs.map(async (item) => {
        try {
          const sub = JSON.parse(item.subJson);
          await webpush.sendNotification(sub, JSON.stringify(payload));
        } catch (err: unknown) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await storage.deletePushSubscription(item.endpoint);
          }
        }
      })
    );
  } catch {
    // Non-fatal: push failure must never block core write actions
  }
}
