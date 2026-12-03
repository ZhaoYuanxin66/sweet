import { Hono } from 'hono';
import type { BootstrapPayload, CanvasItem, PaperTheme, PartnerRole } from '../shared/types.js';
import { createId, haversineKm, sha256Hex, type StorageAdapter } from './storage.js';
import { getWechatPushConfig, saveWechatPushConfig, sendWechatPush } from './webpush.js';
import { buildZipArchive } from './zip.js';

export interface AppRuntime {
  getStorage: () => StorageAdapter;
  notifyPartner?: (storage: StorageAdapter, targetRole: PartnerRole, payload: { title: string; body: string; url?: string }) => Promise<void>;
}

export function createSweetApp(runtime: AppRuntime): Hono {
  const app = new Hono();

  // Public health check
  app.get('/api/health', (c) => c.json({ ok: true, service: 'sweet' }));

  // Media serving route (public by unguessable ID or cached by SW)
  app.get('/media/:filename', async (c) => {
    const storage = runtime.getStorage();
    await storage.ensureInitialized();
    const filename = c.req.param('filename');
    const obj = await storage.readMediaBytes(filename);
    if (!obj) return c.notFound();
    return new Response(obj.data.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': obj.mimeType,
        'Cache-Control': 'public, max-age=31536000, immutable'
      }
    });
  });

  // Passcode verification endpoint (no auth header required)
  app.post('/api/auth/verify', async (c) => {
    const storage = runtime.getStorage();
    await storage.ensureInitialized();
    const body = (await c.req.json().catch(() => ({}))) as { passcode?: string };
    const candidate = (body.passcode ?? '').trim();
    const storedHash = await storage.getMeta('passcode_hash');
    const ok = Boolean(candidate && storedHash && (await sha256Hex(candidate)) === storedHash);
    if (!ok) {
      return c.json({ ok: false, error: '恋爱暗号不对哦，再想想？' }, 401);
    }
    return c.json({ ok: true });
  });

  // Auth middleware for all protected /api/* routes
  app.use('/api/*', async (c, next) => {
    if (c.req.path === '/api/health' || c.req.path === '/api/auth/verify') {
      return next();
    }
    const storage = runtime.getStorage();
    await storage.ensureInitialized();
    const passcode = (c.req.header('X-Couple-Passcode') ?? '').trim();
    const storedHash = await storage.getMeta('passcode_hash');
    if (!passcode || !storedHash || (await sha256Hex(passcode)) !== storedHash) {
      return c.json({ error: 'Unauthorized: invalid passcode' }, 401);
    }
    return next();
  });

  // Bootstrap all initial state in one fast call
  app.get('/api/bootstrap', async (c) => {
    const storage = runtime.getStorage();
    const [settings, partners, recentPokes, dailyPosts, meetups, wishes] = await Promise.all([
      storage.getSettings(),
      storage.getPartners(),
      storage.listPokes(15),
      storage.listDailyPosts(50),
      storage.listMeetups(),
      storage.listWishes()
    ]);

    let distanceKm: number | null = null;
    if (
      partners.him.lat != null &&
      partners.him.lng != null &&
      partners.her.lat != null &&
      partners.her.lng != null
    ) {
      distanceKm = haversineKm(partners.him.lat, partners.him.lng, partners.her.lat, partners.her.lng);
    }

    const payload: BootstrapPayload = {
      settings,
      partners,
      recentPokes,
      dailyPosts,
      meetups,
      wishes,
      distanceKm,
      isReunited: distanceKm !== null && distanceKm < 1.0
    };
    return c.json(payload);
  });

  // Update house settings & passcode
  app.patch('/api/settings', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as {
      houseName?: string;
      anniversaryDate?: string;
      nextMeetDate?: string | null;
      lastMeetDate?: string | null;
      newPasscode?: string;
    };
    if (body.newPasscode && body.newPasscode.trim().length >= 2) {
      await storage.setMeta('passcode_hash', await sha256Hex(body.newPasscode.trim()));
    }
    const settings = await storage.updateSettings({
      houseName: body.houseName,
      anniversaryDate: body.anniversaryDate,
      nextMeetDate: body.nextMeetDate,
      lastMeetDate: body.lastMeetDate
    });
    return c.json({ settings });
  });

  // Update partner profile (nickname, avatar, GPS, weather, status)
  app.patch('/api/partners/:role', async (c) => {
    const role = c.req.param('role') as PartnerRole;
    if (role !== 'him' && role !== 'her') return c.json({ error: 'Invalid role' }, 400);
    const storage = runtime.getStorage();
    const patch = await c.req.json();
    const updated = await storage.updatePartner(role, patch);
    const partners = await storage.getPartners();
    let distanceKm: number | null = null;
    if (
      partners.him.lat != null &&
      partners.him.lng != null &&
      partners.her.lat != null &&
      partners.her.lng != null
    ) {
      distanceKm = haversineKm(partners.him.lat, partners.him.lng, partners.her.lat, partners.her.lng);
    }
    return c.json({
      partner: updated,
      partners,
      distanceKm,
      isReunited: distanceKm !== null && distanceKm < 1.0
    });
  });

  // Poke ("想你了 · 戳一戳")
  app.post('/api/poke', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as { fromRole?: PartnerRole; message?: string };
    const fromRole: PartnerRole = body.fromRole === 'her' ? 'her' : 'him';
    const targetRole: PartnerRole = fromRole === 'him' ? 'her' : 'him';
    const poke = await storage.addPoke(fromRole, body.message || '轻轻戳了戳你，想你啦 💌');
    const partners = await storage.getPartners();
    const senderName = partners[fromRole].nickname;
    if (runtime.notifyPartner) {
      await runtime.notifyPartner(storage, targetRole, {
        title: `${senderName} 戳了戳你 ✨`,
        body: poke.message || '此刻正在想你哦',
        url: '/'
      });
    }
    return c.json({ poke });
  });

  // Media upload (image with optional thumb + audio)
  app.post('/api/media/upload', async (c) => {
    const storage = runtime.getStorage();
    const form = await c.req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return c.json({ error: 'Missing file field' }, 400);
    }
    const kind = (String(form.get('kind') || 'image') === 'audio' ? 'audio' : 'image') as 'image' | 'audio';
    const uploaderRole = (String(form.get('uploaderRole') || 'him') === 'her' ? 'her' : 'him') as PartnerRole;
    const durationSec = form.get('durationSec') ? Number(form.get('durationSec')) : null;
    const width = form.get('width') ? Number(form.get('width')) : null;
    const height = form.get('height') ? Number(form.get('height')) : null;

    const mainBytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = file.type || (kind === 'audio' ? 'audio/mp4' : 'image/jpeg');
    let mainExt = 'jpg';
    if (kind === 'audio') {
      if (mimeType.includes('wav')) mainExt = 'wav';
      else if (mimeType.includes('webm')) mainExt = 'webm';
      else mainExt = 'm4a';
    } else if (mimeType.includes('png')) {
      mainExt = 'png';
    } else if (mimeType.includes('webp')) {
      mainExt = 'webp';
    }

    let thumbBytes: Uint8Array | null = null;
    const thumbFile = form.get('thumb');
    if (thumbFile instanceof File) {
      thumbBytes = new Uint8Array(await thumbFile.arrayBuffer());
    }

    const id = createId(kind === 'audio' ? 'aud' : 'img');
    const record = await storage.saveMedia({
      id,
      kind,
      mimeType,
      mainBytes,
      mainExt,
      thumbBytes,
      durationSec,
      width,
      height,
      uploaderRole
    });
    return c.json({ media: record });
  });

  // Daily posts CRUD & interactions
  app.get('/api/daily', async (c) => {
    const storage = runtime.getStorage();
    const posts = await storage.listDailyPosts(60);
    return c.json({ posts });
  });

  app.post('/api/daily', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as {
      authorRole?: PartnerRole;
      content?: string;
      mediaIds?: string[];
      audioId?: string | null;
      city?: string | null;
    };
    const authorRole: PartnerRole = body.authorRole === 'her' ? 'her' : 'him';
    const post = await storage.createDailyPost({
      authorRole,
      content: (body.content ?? '').trim(),
      mediaIds: Array.isArray(body.mediaIds) ? body.mediaIds : [],
      audioId: body.audioId ?? null,
      city: body.city ?? null
    });

    const targetRole: PartnerRole = authorRole === 'him' ? 'her' : 'him';
    const partners = await storage.getPartners();
    if (runtime.notifyPartner) {
      await runtime.notifyPartner(storage, targetRole, {
        title: `${partners[authorRole].nickname} 发了一条新日常 📸`,
        body: post.content ? post.content.slice(0, 48) : '快点开看看照片和语音吧',
        url: '/'
      });
    }
    return c.json({ post });
  });

  app.post('/api/daily/:id/react', async (c) => {
    const storage = runtime.getStorage();
    const postId = c.req.param('id');
    const body = (await c.req.json().catch(() => ({}))) as { role?: PartnerRole; emoji?: string };
    const role: PartnerRole = body.role === 'her' ? 'her' : 'him';
    const reactions = await storage.toggleDailyReaction(postId, role, body.emoji || '❤️');
    return c.json({ reactions });
  });

  app.post('/api/daily/:id/comments', async (c) => {
    const storage = runtime.getStorage();
    const postId = c.req.param('id');
    const body = (await c.req.json().catch(() => ({}))) as { authorRole?: PartnerRole; content?: string };
    const content = (body.content ?? '').trim();
    if (!content) return c.json({ error: '评论不能为空' }, 400);
    const authorRole: PartnerRole = body.authorRole === 'her' ? 'her' : 'him';
    const comment = await storage.addDailyComment(postId, authorRole, content);

    const targetRole: PartnerRole = authorRole === 'him' ? 'her' : 'him';
    const partners = await storage.getPartners();
    if (runtime.notifyPartner) {
      await runtime.notifyPartner(storage, targetRole, {
        title: `${partners[authorRole].nickname} 回复了你 💬`,
        body: content.slice(0, 48),
        url: '/'
      });
    }
    return c.json({ comment });
  });

  app.delete('/api/daily/:id', async (c) => {
    const storage = runtime.getStorage();
    await storage.deleteDailyPost(c.req.param('id'));
    return c.json({ ok: true });
  });

  // Meetups & Scrapbook pages
  app.get('/api/meetups', async (c) => {
    const storage = runtime.getStorage();
    const meetups = await storage.listMeetups();
    return c.json({ meetups });
  });

  app.post('/api/meetups', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as {
      title?: string;
      meetDate?: string;
      endDate?: string | null;
      city?: string | null;
      coverMediaId?: string | null;
      summary?: string | null;
    };
    const title = (body.title ?? '').trim() || '新的重逢纪念';
    const meetDate = body.meetDate || new Date().toISOString().slice(0, 10);
    const meetup = await storage.createMeetup({
      title,
      meetDate,
      endDate: body.endDate ?? null,
      city: body.city ?? null,
      coverMediaId: body.coverMediaId ?? null,
      summary: body.summary ?? null
    });
    return c.json({ meetup });
  });

  app.patch('/api/meetups/:id', async (c) => {
    const storage = runtime.getStorage();
    const patch = await c.req.json();
    const meetup = await storage.updateMeetup(c.req.param('id'), patch);
    if (!meetup) return c.notFound();
    return c.json({ meetup });
  });

  app.delete('/api/meetups/:id', async (c) => {
    const storage = runtime.getStorage();
    await storage.deleteMeetup(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/meetups/:id/pages', async (c) => {
    const storage = runtime.getStorage();
    const pages = await storage.listScrapbookPages(c.req.param('id'));
    return c.json({ pages });
  });

  app.put('/api/meetups/:id/pages', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as {
      updatedBy?: PartnerRole;
      pages?: Array<{
        id: string;
        pageIndex: number;
        paperTheme: PaperTheme;
        items: CanvasItem[];
        version?: number;
      }>;
    };
    const updatedBy: PartnerRole = body.updatedBy === 'her' ? 'her' : 'him';
    const pages = await storage.saveScrapbookPages(c.req.param('id'), body.pages ?? [], updatedBy);
    return c.json({ pages });
  });

  // Wishes (Simple shared wishlist)
  app.get('/api/wishes', async (c) => {
    const storage = runtime.getStorage();
    const wishes = await storage.listWishes();
    return c.json({ wishes });
  });

  app.post('/api/wishes', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as { title?: string; createdBy?: PartnerRole };
    const title = (body.title ?? '').trim();
    if (!title) return c.json({ error: '心愿内容不能为空' }, 400);
    const createdBy: PartnerRole = body.createdBy === 'her' ? 'her' : 'him';
    const wish = await storage.createWish(title, createdBy);

    const targetRole: PartnerRole = createdBy === 'him' ? 'her' : 'him';
    const partners = await storage.getPartners();
    if (runtime.notifyPartner) {
      await runtime.notifyPartner(storage, targetRole, {
        title: `${partners[createdBy].nickname} 写下了一个新心愿 ✨`,
        body: title.slice(0, 48),
        url: '/'
      });
    }
    return c.json({ wish });
  });

  app.patch('/api/wishes/:id/toggle', async (c) => {
    const storage = runtime.getStorage();
    const wish = await storage.toggleWish(c.req.param('id'));
    if (!wish) return c.notFound();
    return c.json({ wish });
  });

  app.delete('/api/wishes/:id', async (c) => {
    const storage = runtime.getStorage();
    await storage.deleteWish(c.req.param('id'));
    return c.json({ ok: true });
  });

  // Web Push subscription registration
  app.post('/api/push/subscribe', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as {
      role?: PartnerRole;
      subscription?: { endpoint?: string };
    };
    const endpoint = body.subscription?.endpoint;
    if (!endpoint) return c.json({ error: 'Invalid subscription' }, 400);
    const role: PartnerRole = body.role === 'her' ? 'her' : 'him';
    await storage.savePushSubscription(endpoint, role, JSON.stringify(body.subscription));
    return c.json({ ok: true });
  });

  // WeChat push config (PushPlus / ServerChan) per partner role
  app.get('/api/push/wechat/:role', async (c) => {
    const role = c.req.param('role') as PartnerRole;
    if (role !== 'him' && role !== 'her') return c.json({ error: 'Invalid role' }, 400);
    const storage = runtime.getStorage();
    const cfg = await getWechatPushConfig(storage, role);
    if (!cfg) return c.json({ configured: false, provider: 'pushplus', maskedToken: '' });
    const masked =
      cfg.token.length > 8
        ? `${cfg.token.slice(0, 4)}****${cfg.token.slice(-4)}`
        : '****';
    return c.json({ configured: true, provider: cfg.provider, maskedToken: masked });
  });

  app.put('/api/push/wechat/:role', async (c) => {
    const role = c.req.param('role') as PartnerRole;
    if (role !== 'him' && role !== 'her') return c.json({ error: 'Invalid role' }, 400);
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as {
      provider?: 'pushplus' | 'serverchan';
      token?: string;
      sendTest?: boolean;
    };
    const token = (body.token ?? '').trim();
    const provider = body.provider === 'serverchan' ? 'serverchan' : 'pushplus';
    if (!token) {
      await saveWechatPushConfig(storage, role, null);
      return c.json({ ok: true, configured: false });
    }
    await saveWechatPushConfig(storage, role, { provider, token });
    let testResult: { sent: boolean; error?: string } | null = null;
    if (body.sendTest) {
      testResult = await sendWechatPush(storage, role, {
        title: 'Sweet 小屋微信提醒已开通 🔔',
        body: '以后对方戳一戳、发日常或写心愿，你的微信 1 秒就会收到通知哦 ✨'
      });
    }
    return c.json({ ok: true, configured: true, testResult });
  });

  // Send a test Web Push notification to current role's subscribed device(s)
  app.post('/api/push/test', async (c) => {
    const storage = runtime.getStorage();
    const body = (await c.req.json().catch(() => ({}))) as { role?: PartnerRole };
    const role: PartnerRole = body.role === 'her' ? 'her' : 'him';
    if (runtime.notifyPartner) {
      await runtime.notifyPartner(storage, role, {
        title: 'Sweet 小屋提醒已开启 🔔',
        body: '以后对方戳一戳、发日常或添心愿，你都会第一时间收到通知哦 ✨',
        url: '/'
      });
    }
    return c.json({ ok: true });
  });

  // One-click full ZIP backup export
  app.get('/api/backup/export', async (c) => {
    const storage = runtime.getStorage();
    const entries = await storage.exportBackupEntries();
    const zipBytes = buildZipArchive(entries);
    const dateTag = new Date().toISOString().slice(0, 10);
    return new Response(zipBytes.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="sweet-backup-${dateTag}.zip"`
      }
    });
  });

  return app;
}
