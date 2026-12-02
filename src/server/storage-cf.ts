import type {
  CanvasItem,
  CoupleSettings,
  DailyComment,
  DailyPost,
  DailyReaction,
  MediaRecord,
  Meetup,
  PaperTheme,
  PartnerProfile,
  PartnerRole,
  PokeRecord,
  ScrapbookPage,
  WishItem
} from '../shared/types.js';
import {
  createId,
  sha256Hex,
  type BackupEntry,
  type StorageAdapter,
  type StoredMediaObject
} from './storage.js';

export interface CloudflareEnv {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS?: Fetcher;
}

export class CloudflareD1R2Adapter implements StorageAdapter {
  private db: D1Database;
  private r2: R2Bucket;
  private initialized = false;

  constructor(env: CloudflareEnv) {
    this.db = env.DB;
    this.r2 = env.MEDIA;
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    const now = Date.now();
    const today = new Date().toISOString().slice(0, 10);

    if ((await this.getMeta('house_name')) === null) {
      await this.setMeta('house_name', 'Sweet');
    }
    if ((await this.getMeta('passcode_hash')) === null) {
      await this.setMeta('passcode_hash', await sha256Hex('520'));
    }
    if ((await this.getMeta('anniversary_date')) === null) {
      await this.setMeta('anniversary_date', today);
    }

    const partnersRes = await this.db.prepare('SELECT role FROM partners').all<{ role: string }>();
    const roles = new Set(partnersRes.results.map((r) => r.role));
    if (!roles.has('him')) {
      await this.db
        .prepare(
          `INSERT INTO partners (role, nickname, city, status_emoji, status_text, updated_at)
           VALUES ('him', '他', '等待定位', '☀️', '在想你', ?)`
        )
        .bind(now)
        .run();
    }
    if (!roles.has('her')) {
      await this.db
        .prepare(
          `INSERT INTO partners (role, nickname, city, status_emoji, status_text, updated_at)
           VALUES ('her', '她', '等待定位', '🌙', '认真生活中', ?)`
        )
        .bind(now)
        .run();
    }
    this.initialized = true;
  }

  async getMeta(key: string): Promise<string | null> {
    const row = await this.db.prepare('SELECT value FROM kv_meta WHERE key = ?').bind(key).first<{ value: string }>();
    return row ? row.value : null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO kv_meta (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(key, value, Date.now())
      .run();
  }

  async getSettings(): Promise<CoupleSettings> {
    const houseName = (await this.getMeta('house_name')) ?? 'Sweet';
    const anniversaryDate = (await this.getMeta('anniversary_date')) ?? new Date().toISOString().slice(0, 10);
    const nextMeetDate = await this.getMeta('next_meet_date');
    const lastMeetDate = await this.getMeta('last_meet_date');
    const vapidRaw = await this.getMeta('vapid_keys');
    let vapidPublicKey: string | null = null;
    if (vapidRaw) {
      try {
        vapidPublicKey = JSON.parse(vapidRaw).publicKey ?? null;
      } catch {
        vapidPublicKey = null;
      }
    }
    return {
      houseName,
      anniversaryDate,
      nextMeetDate: nextMeetDate || null,
      lastMeetDate: lastMeetDate || null,
      vapidPublicKey
    };
  }

  async updateSettings(patch: Partial<CoupleSettings>): Promise<CoupleSettings> {
    if (patch.houseName !== undefined) await this.setMeta('house_name', patch.houseName.trim() || 'Sweet');
    if (patch.anniversaryDate !== undefined) await this.setMeta('anniversary_date', patch.anniversaryDate);
    if (patch.nextMeetDate !== undefined) await this.setMeta('next_meet_date', patch.nextMeetDate ?? '');
    if (patch.lastMeetDate !== undefined) await this.setMeta('last_meet_date', patch.lastMeetDate ?? '');
    return this.getSettings();
  }

  private mapPartnerRow(r: Record<string, unknown>): PartnerProfile {
    return {
      role: r.role as PartnerRole,
      nickname: String(r.nickname),
      avatarUrl: (r.avatar_url as string | null) ?? null,
      city: (r.city as string | null) ?? null,
      lat: (r.lat as number | null) ?? null,
      lng: (r.lng as number | null) ?? null,
      weatherText: (r.weather_text as string | null) ?? null,
      tempC: (r.temp_c as number | null) ?? null,
      statusEmoji: (r.status_emoji as string | null) ?? null,
      statusText: (r.status_text as string | null) ?? null,
      updatedAt: Number(r.updated_at)
    };
  }

  async getPartners(): Promise<{ him: PartnerProfile; her: PartnerProfile }> {
    const res = await this.db.prepare('SELECT * FROM partners').all<Record<string, unknown>>();
    const himRow = res.results.find((r) => r.role === 'him')!;
    const herRow = res.results.find((r) => r.role === 'her')!;
    return {
      him: this.mapPartnerRow(himRow),
      her: this.mapPartnerRow(herRow)
    };
  }

  async updatePartner(role: PartnerRole, patch: Partial<PartnerProfile>): Promise<PartnerProfile> {
    const current = (await this.getPartners())[role];
    const next: PartnerProfile = {
      ...current,
      ...patch,
      role,
      updatedAt: Date.now()
    };
    await this.db
      .prepare(
        `UPDATE partners
         SET nickname = ?, avatar_url = ?, city = ?, lat = ?, lng = ?, weather_text = ?, temp_c = ?, status_emoji = ?, status_text = ?, updated_at = ?
         WHERE role = ?`
      )
      .bind(
        next.nickname,
        next.avatarUrl ?? null,
        next.city ?? null,
        next.lat ?? null,
        next.lng ?? null,
        next.weatherText ?? null,
        next.tempC ?? null,
        next.statusEmoji ?? null,
        next.statusText ?? null,
        next.updatedAt,
        role
      )
      .run();
    return next;
  }

  async listPokes(limit = 15): Promise<PokeRecord[]> {
    const res = await this.db
      .prepare('SELECT id, from_role, message, created_at FROM pokes ORDER BY created_at DESC LIMIT ?')
      .bind(limit)
      .all<Record<string, unknown>>();
    return res.results.map((r) => ({
      id: String(r.id),
      fromRole: r.from_role as PartnerRole,
      message: (r.message as string | null) ?? null,
      createdAt: Number(r.created_at)
    }));
  }

  async addPoke(fromRole: PartnerRole, message?: string): Promise<PokeRecord> {
    const poke: PokeRecord = {
      id: createId('poke'),
      fromRole,
      message: message ?? null,
      createdAt: Date.now()
    };
    await this.db
      .prepare('INSERT INTO pokes (id, from_role, message, created_at) VALUES (?, ?, ?, ?)')
      .bind(poke.id, poke.fromRole, poke.message ?? null, poke.createdAt)
      .run();
    return poke;
  }

  async saveMedia(params: {
    id: string;
    kind: 'image' | 'audio';
    mimeType: string;
    mainBytes: Uint8Array;
    mainExt: string;
    thumbBytes?: Uint8Array | null;
    durationSec?: number | null;
    width?: number | null;
    height?: number | null;
    uploaderRole: PartnerRole;
  }): Promise<MediaRecord> {
    const now = Date.now();
    const mainName = `${params.id}.${params.mainExt}`;
    await this.r2.put(mainName, params.mainBytes, {
      httpMetadata: { contentType: params.mimeType }
    });

    let thumbName: string | null = null;
    if (params.thumbBytes && params.thumbBytes.length > 0) {
      thumbName = `${params.id}_thumb.jpg`;
      await this.r2.put(thumbName, params.thumbBytes, {
        httpMetadata: { contentType: 'image/jpeg' }
      });
    }

    await this.db
      .prepare(
        `INSERT INTO media_files (id, kind, mime_type, file_path, thumb_path, duration_sec, width, height, uploader_role, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        params.id,
        params.kind,
        params.mimeType,
        mainName,
        thumbName,
        params.durationSec ?? null,
        params.width ?? null,
        params.height ?? null,
        params.uploaderRole,
        now
      )
      .run();

    return {
      id: params.id,
      kind: params.kind,
      mimeType: params.mimeType,
      url: `/media/${mainName}`,
      thumbUrl: thumbName ? `/media/${thumbName}` : null,
      durationSec: params.durationSec ?? null,
      width: params.width ?? null,
      height: params.height ?? null,
      uploaderRole: params.uploaderRole,
      createdAt: now
    };
  }

  async getMediaRecord(id: string): Promise<(MediaRecord & { filePath: string; thumbPath?: string | null }) | null> {
    const r = await this.db.prepare('SELECT * FROM media_files WHERE id = ?').bind(id).first<Record<string, unknown>>();
    if (!r) return null;
    return {
      id: String(r.id),
      kind: r.kind as 'image' | 'audio',
      mimeType: String(r.mime_type),
      filePath: String(r.file_path),
      thumbPath: (r.thumb_path as string | null) ?? null,
      url: `/media/${r.file_path}`,
      thumbUrl: r.thumb_path ? `/media/${r.thumb_path}` : null,
      durationSec: (r.duration_sec as number | null) ?? null,
      width: (r.width as number | null) ?? null,
      height: (r.height as number | null) ?? null,
      uploaderRole: r.uploader_role as PartnerRole,
      createdAt: Number(r.created_at)
    };
  }

  async readMediaBytes(objectPath: string): Promise<StoredMediaObject | null> {
    const key = objectPath.replace(/^\/+/, '');
    const obj = await this.r2.get(key);
    if (!obj) return null;
    const buf = new Uint8Array(await obj.arrayBuffer());
    return {
      data: buf,
      mimeType: obj.httpMetadata?.contentType || 'application/octet-stream'
    };
  }

  async listDailyPosts(limit = 50): Promise<DailyPost[]> {
    const res = await this.db
      .prepare('SELECT * FROM daily_posts ORDER BY created_at DESC LIMIT ?')
      .bind(limit)
      .all<Record<string, unknown>>();
    const allIds = new Set<string>();
    for (const r of res.results) {
      for (const id of JSON.parse(String(r.media_ids_json || '[]')) as string[]) allIds.add(id);
      if (r.audio_id) allIds.add(String(r.audio_id));
    }
    const mediaMap = new Map<string, MediaRecord>();
    for (const id of allIds) {
      const m = await this.getMediaRecord(id);
      if (m) mediaMap.set(id, m);
    }

    const cRes = await this.db.prepare('SELECT * FROM daily_comments ORDER BY created_at ASC').all<Record<string, unknown>>();
    const cMap = new Map<string, DailyComment[]>();
    for (const c of cRes.results) {
      const pid = String(c.post_id);
      const arr = cMap.get(pid) ?? [];
      arr.push({
        id: String(c.id),
        postId: pid,
        authorRole: c.author_role as PartnerRole,
        content: String(c.content),
        createdAt: Number(c.created_at)
      });
      cMap.set(pid, arr);
    }

    return res.results.map((r) => {
      const mids = JSON.parse(String(r.media_ids_json || '[]')) as string[];
      return {
        id: String(r.id),
        authorRole: r.author_role as PartnerRole,
        content: String(r.content),
        media: mids.map((id) => mediaMap.get(id)).filter((x): x is MediaRecord => Boolean(x)),
        audio: r.audio_id ? mediaMap.get(String(r.audio_id)) ?? null : null,
        city: (r.city as string | null) ?? null,
        reactions: JSON.parse(String(r.reactions_json || '[]')) as DailyReaction[],
        comments: cMap.get(String(r.id)) ?? [],
        createdAt: Number(r.created_at),
        updatedAt: Number(r.updated_at)
      };
    });
  }

  async createDailyPost(params: {
    authorRole: PartnerRole;
    content: string;
    mediaIds: string[];
    audioId?: string | null;
    city?: string | null;
  }): Promise<DailyPost> {
    const id = createId('post');
    const now = Date.now();
    await this.db
      .prepare(
        `INSERT INTO daily_posts (id, author_role, content, media_ids_json, audio_id, city, reactions_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?)`
      )
      .bind(
        id,
        params.authorRole,
        params.content,
        JSON.stringify(params.mediaIds),
        params.audioId ?? null,
        params.city ?? null,
        now,
        now
      )
      .run();
    const list = await this.listDailyPosts(1);
    return list[0];
  }

  async toggleDailyReaction(postId: string, role: PartnerRole, emoji: string): Promise<DailyReaction[]> {
    const row = await this.db
      .prepare('SELECT reactions_json FROM daily_posts WHERE id = ?')
      .bind(postId)
      .first<{ reactions_json: string }>();
    if (!row) return [];
    const current = JSON.parse(row.reactions_json || '[]') as DailyReaction[];
    const idx = current.findIndex((item) => item.role === role && item.emoji === emoji);
    if (idx >= 0) current.splice(idx, 1);
    else current.push({ role, emoji });
    await this.db
      .prepare('UPDATE daily_posts SET reactions_json = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(current), Date.now(), postId)
      .run();
    return current;
  }

  async addDailyComment(postId: string, authorRole: PartnerRole, content: string): Promise<DailyComment> {
    const comment: DailyComment = {
      id: createId('cmt'),
      postId,
      authorRole,
      content,
      createdAt: Date.now()
    };
    await this.db
      .prepare('INSERT INTO daily_comments (id, post_id, author_role, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(comment.id, comment.postId, comment.authorRole, comment.content, comment.createdAt)
      .run();
    return comment;
  }

  async deleteDailyPost(postId: string): Promise<void> {
    await this.db.prepare('DELETE FROM daily_comments WHERE post_id = ?').bind(postId).run();
    await this.db.prepare('DELETE FROM daily_posts WHERE id = ?').bind(postId).run();
  }

  async listMeetups(): Promise<Meetup[]> {
    const res = await this.db
      .prepare(
        `SELECT m.*, (SELECT COUNT(*) FROM scrapbook_pages p WHERE p.meetup_id = m.id) AS page_count
         FROM meetups m
         ORDER BY m.meet_date DESC, m.meet_number DESC`
      )
      .all<Record<string, unknown>>();
    return res.results.map((r) => ({
      id: String(r.id),
      meetNumber: Number(r.meet_number),
      title: String(r.title),
      meetDate: String(r.meet_date),
      endDate: (r.end_date as string | null) ?? null,
      city: (r.city as string | null) ?? null,
      coverMediaId: (r.cover_media_id as string | null) ?? null,
      summary: (r.summary as string | null) ?? null,
      pageCount: Number(r.page_count ?? 0),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at)
    }));
  }

  async createMeetup(params: {
    title: string;
    meetDate: string;
    endDate?: string | null;
    city?: string | null;
    coverMediaId?: string | null;
    summary?: string | null;
  }): Promise<Meetup> {
    const now = Date.now();
    const id = createId('meet');
    const maxRow = await this.db.prepare('SELECT COALESCE(MAX(meet_number), 0) as m FROM meetups').first<{ m: number }>();
    const meetNumber = Number(maxRow?.m ?? 0) + 1;

    await this.db
      .prepare(
        `INSERT INTO meetups (id, meet_number, title, meet_date, end_date, city, cover_media_id, summary, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        meetNumber,
        params.title,
        params.meetDate,
        params.endDate ?? null,
        params.city ?? null,
        params.coverMediaId ?? null,
        params.summary ?? null,
        now,
        now
      )
      .run();

    const starterItems: CanvasItem[] = [
      {
        id: createId('it'),
        type: 'sticker',
        stickerType: 'washi-peach',
        x: 32,
        y: 6,
        width: 36,
        rotation: -2,
        zIndex: 1
      },
      {
        id: createId('it'),
        type: 'text',
        text: params.title,
        color: '#3D322C',
        fontScale: 4.8,
        bgStyle: 'note',
        align: 'center',
        x: 15,
        y: 18,
        width: 70,
        rotation: 0,
        zIndex: 2
      }
    ];
    await this.db
      .prepare(
        `INSERT INTO scrapbook_pages (id, meetup_id, page_index, paper_theme, items_json, updated_by, version, updated_at)
         VALUES (?, ?, 0, 'cream', ?, 'him', 1, ?)`
      )
      .bind(createId('pg'), id, JSON.stringify(starterItems), now)
      .run();

    return {
      id,
      meetNumber,
      title: params.title,
      meetDate: params.meetDate,
      endDate: params.endDate ?? null,
      city: params.city ?? null,
      coverMediaId: params.coverMediaId ?? null,
      summary: params.summary ?? null,
      pageCount: 1,
      createdAt: now,
      updatedAt: now
    };
  }

  async updateMeetup(
    id: string,
    patch: Partial<Pick<Meetup, 'title' | 'meetDate' | 'endDate' | 'city' | 'coverMediaId' | 'summary' | 'meetNumber'>>
  ): Promise<Meetup | null> {
    const existing = (await this.listMeetups()).find((m) => m.id === id);
    if (!existing) return null;
    const next: Meetup = { ...existing, ...patch, updatedAt: Date.now() };
    await this.db
      .prepare(
        `UPDATE meetups
         SET meet_number = ?, title = ?, meet_date = ?, end_date = ?, city = ?, cover_media_id = ?, summary = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        next.meetNumber,
        next.title,
        next.meetDate,
        next.endDate ?? null,
        next.city ?? null,
        next.coverMediaId ?? null,
        next.summary ?? null,
        next.updatedAt,
        id
      )
      .run();
    return next;
  }

  async deleteMeetup(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM scrapbook_pages WHERE meetup_id = ?').bind(id).run();
    await this.db.prepare('DELETE FROM meetups WHERE id = ?').bind(id).run();
  }

  async listScrapbookPages(meetupId: string): Promise<ScrapbookPage[]> {
    const res = await this.db
      .prepare('SELECT * FROM scrapbook_pages WHERE meetup_id = ? ORDER BY page_index ASC')
      .bind(meetupId)
      .all<Record<string, unknown>>();
    return res.results.map((r) => ({
      id: String(r.id),
      meetupId: String(r.meetup_id),
      pageIndex: Number(r.page_index),
      paperTheme: r.paper_theme as PaperTheme,
      items: JSON.parse(String(r.items_json || '[]')) as CanvasItem[],
      updatedBy: (r.updated_by as PartnerRole | null) ?? null,
      version: Number(r.version),
      updatedAt: Number(r.updated_at)
    }));
  }

  async saveScrapbookPages(
    meetupId: string,
    pages: Array<{ id: string; pageIndex: number; paperTheme: PaperTheme; items: CanvasItem[]; version?: number }>,
    updatedBy: PartnerRole
  ): Promise<ScrapbookPage[]> {
    const now = Date.now();
    const stmts: D1PreparedStatement[] = [
      this.db.prepare('DELETE FROM scrapbook_pages WHERE meetup_id = ?').bind(meetupId)
    ];
    pages.forEach((p, idx) => {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO scrapbook_pages (id, meetup_id, page_index, paper_theme, items_json, updated_by, version, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            p.id || createId('pg'),
            meetupId,
            idx,
            p.paperTheme || 'cream',
            JSON.stringify(p.items || []),
            updatedBy,
            (p.version ?? 0) + 1,
            now
          )
      );
    });
    stmts.push(this.db.prepare('UPDATE meetups SET updated_at = ? WHERE id = ?').bind(now, meetupId));
    await this.db.batch(stmts);
    return this.listScrapbookPages(meetupId);
  }

  async savePushSubscription(endpoint: string, role: PartnerRole, subJson: string): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, role, sub_json, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET role = excluded.role, sub_json = excluded.sub_json`
      )
      .bind(endpoint, role, subJson, Date.now())
      .run();
  }

  async listPushSubscriptions(targetRole?: PartnerRole): Promise<Array<{ endpoint: string; role: PartnerRole; subJson: string }>> {
    const res = targetRole
      ? await this.db
          .prepare('SELECT endpoint, role, sub_json FROM push_subscriptions WHERE role = ?')
          .bind(targetRole)
          .all<Record<string, unknown>>()
      : await this.db
          .prepare('SELECT endpoint, role, sub_json FROM push_subscriptions')
          .all<Record<string, unknown>>();
    return res.results.map((r) => ({
      endpoint: String(r.endpoint),
      role: r.role as PartnerRole,
      subJson: String(r.sub_json)
    }));
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    await this.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(endpoint).run();
  }

  async listWishes(): Promise<WishItem[]> {
    const res = await this.db
      .prepare('SELECT id, title, is_done, done_date, created_by, created_at FROM wishes ORDER BY is_done ASC, created_at DESC')
      .all<Record<string, unknown>>();
    return res.results.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      isDone: Boolean(Number(r.is_done)),
      doneDate: (r.done_date as string | null) ?? null,
      createdBy: r.created_by as PartnerRole,
      createdAt: Number(r.created_at)
    }));
  }

  async createWish(title: string, createdBy: PartnerRole): Promise<WishItem> {
    const wish: WishItem = {
      id: createId('wish'),
      title: title.trim(),
      isDone: false,
      doneDate: null,
      createdBy,
      createdAt: Date.now()
    };
    await this.db
      .prepare(
        `INSERT INTO wishes (id, title, is_done, done_date, created_by, created_at)
         VALUES (?, ?, 0, NULL, ?, ?)`
      )
      .bind(wish.id, wish.title, wish.createdBy, wish.createdAt)
      .run();
    return wish;
  }

  async toggleWish(id: string): Promise<WishItem | null> {
    const row = await this.db
      .prepare('SELECT id, title, is_done, done_date, created_by, created_at FROM wishes WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return null;
    const nextDone = Number(row.is_done) ? 0 : 1;
    const doneDate = nextDone ? new Date().toISOString().slice(0, 10) : null;
    await this.db.prepare('UPDATE wishes SET is_done = ?, done_date = ? WHERE id = ?').bind(nextDone, doneDate, id).run();
    return {
      id: String(row.id),
      title: String(row.title),
      isDone: Boolean(nextDone),
      doneDate,
      createdBy: row.created_by as PartnerRole,
      createdAt: Number(row.created_at)
    };
  }

  async deleteWish(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM wishes WHERE id = ?').bind(id).run();
  }

  async exportBackupEntries(): Promise<BackupEntry[]> {
    const encoder = new TextEncoder();
    const snapshot = {
      exportedAt: new Date().toISOString(),
      settings: await this.getSettings(),
      partners: await this.getPartners(),
      pokes: await this.listPokes(1000),
      dailyPosts: await this.listDailyPosts(1000),
      meetups: await this.listMeetups(),
      wishes: await this.listWishes(),
      scrapbookPagesByMeetup: {} as Record<string, ScrapbookPage[]>
    };
    for (const m of snapshot.meetups) {
      snapshot.scrapbookPagesByMeetup[m.id] = await this.listScrapbookPages(m.id);
    }
    const entries: BackupEntry[] = [
      { name: 'sweet-backup.json', data: encoder.encode(JSON.stringify(snapshot, null, 2)) }
    ];
    const listed = await this.r2.list();
    for (const obj of listed.objects) {
      const data = await this.r2.get(obj.key);
      if (data) {
        entries.push({
          name: `media/${obj.key}`,
          data: new Uint8Array(await data.arrayBuffer())
        });
      }
    }
    return entries;
  }
}
