import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

export class NodeSqliteAdapter implements StorageAdapter {
  private db: DatabaseSync;
  private mediaDir: string;
  private schemaPath: string;
  private initialized = false;

  constructor(options?: { dataDir?: string; schemaPath?: string }) {
    const rootDir = process.cwd();
    const dataDir = options?.dataDir ?? path.join(rootDir, 'data');
    this.mediaDir = path.join(dataDir, 'media');
    this.schemaPath = options?.schemaPath ?? path.join(rootDir, 'schema.sql');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.db = new DatabaseSync(path.join(dataDir, 'sweet.db'));
    this.db.exec('PRAGMA journal_mode = WAL;');
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    const schemaSql = fs.readFileSync(this.schemaPath, 'utf-8');
    this.db.exec(schemaSql);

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

    // Ensure both partner rows exist
    const existingPartners = this.db.prepare('SELECT role FROM partners').all() as Array<{ role: string }>;
    const roles = new Set(existingPartners.map((r) => r.role));
    if (!roles.has('him')) {
      this.db
        .prepare(
          `INSERT INTO partners (role, nickname, city, status_emoji, status_text, updated_at)
           VALUES ('him', '他', '等待定位', '☀️', '在想你', ?)`
        )
        .run(now);
    }
    if (!roles.has('her')) {
      this.db
        .prepare(
          `INSERT INTO partners (role, nickname, city, status_emoji, status_text, updated_at)
           VALUES ('her', '她', '等待定位', '🌙', '认真生活中', ?)`
        )
        .run(now);
    }

    // Seed welcoming initial content only when completely fresh
    const postCount = (this.db.prepare('SELECT COUNT(*) as c FROM daily_posts').get() as { c: number }).c;
    const meetupCount = (this.db.prepare('SELECT COUNT(*) as c FROM meetups').get() as { c: number }).c;

    if (postCount === 0 && meetupCount === 0) {
      const welcomePostId = createId('post');
      this.db
        .prepare(
          `INSERT INTO daily_posts (id, author_role, content, media_ids_json, audio_id, city, reactions_json, created_at, updated_at)
           VALUES (?, 'him', ?, '[]', NULL, 'Sweet 小屋', ?, ?, ?)`
        )
        .run(
          welcomePostId,
          '欢迎来到我们的 Sweet 专属小屋 ✨\n以后每天的小碎碎念、随手拍的照片和语音小纸条，都会乖乖躺在这里等你来看。',
          JSON.stringify([{ role: 'her', emoji: '❤️' }]),
          now,
          now
        );

      const meetupId = createId('meet');
      this.db
        .prepare(
          `INSERT INTO meetups (id, meet_number, title, meet_date, end_date, city, cover_media_id, summary, created_at, updated_at)
           VALUES (?, 1, '我们的第一次重逢手账（示例）', ?, NULL, '相聚的城市', NULL, '点击右上角「布置本页」，就能自由贴照片、换胶带、旋转文字排版啦！', ?, ?)`
        )
        .run(meetupId, today, now, now);

      const page1Items: CanvasItem[] = [
        {
          id: createId('it'),
          type: 'sticker',
          stickerType: 'washi-yellow',
          x: 24,
          y: 6,
          width: 52,
          rotation: -3,
          zIndex: 1
        },
        {
          id: createId('it'),
          type: 'text',
          text: '跨过山海去见你\n翻开这本只属于我们的画册 💌',
          color: '#3D322C',
          fontScale: 4.5,
          bgStyle: 'note',
          align: 'center',
          x: 12,
          y: 16,
          width: 76,
          rotation: -1.5,
          zIndex: 2
        },
        {
          id: createId('it'),
          type: 'sticker',
          stickerType: 'ticket-stub',
          x: 14,
          y: 44,
          width: 44,
          rotation: -7,
          zIndex: 3
        },
        {
          id: createId('it'),
          type: 'sticker',
          stickerType: 'heart-doodle',
          x: 64,
          y: 52,
          width: 22,
          rotation: 12,
          zIndex: 4
        },
        {
          id: createId('it'),
          type: 'text',
          text: '👉 左右滑动可以翻页，点右上角「布置本页」即可上传照片与自由拖拽排版',
          color: '#7A6B63',
          fontScale: 3.3,
          bgStyle: 'none',
          align: 'center',
          x: 10,
          y: 78,
          width: 80,
          rotation: 0,
          zIndex: 5
        }
      ];

      const page2Items: CanvasItem[] = [
        {
          id: createId('it'),
          type: 'sticker',
          stickerType: 'washi-peach',
          x: 30,
          y: 8,
          width: 42,
          rotation: 2,
          zIndex: 1
        },
        {
          id: createId('it'),
          type: 'text',
          text: 'Page 2 · 预留给下一张合照的位置 ✨',
          color: '#3D322C',
          fontScale: 4.0,
          bgStyle: 'pill',
          align: 'center',
          x: 15,
          y: 35,
          width: 70,
          rotation: 1.5,
          zIndex: 2
        },
        {
          id: createId('it'),
          type: 'sticker',
          stickerType: 'coffee',
          x: 38,
          y: 55,
          width: 24,
          rotation: -6,
          zIndex: 3
        }
      ];

      this.db
        .prepare(
          `INSERT INTO scrapbook_pages (id, meetup_id, page_index, paper_theme, items_json, updated_by, version, updated_at)
           VALUES (?, ?, 0, 'grid', ?, 'him', 1, ?)`
        )
        .run(createId('pg'), meetupId, JSON.stringify(page1Items), now);

      this.db
        .prepare(
          `INSERT INTO scrapbook_pages (id, meetup_id, page_index, paper_theme, items_json, updated_by, version, updated_at)
           VALUES (?, ?, 1, 'cream', ?, 'him', 1, ?)`
        )
        .run(createId('pg'), meetupId, JSON.stringify(page2Items), now);
    }

    this.initialized = true;
  }

  async getMeta(key: string): Promise<string | null> {
    const row = this.db.prepare('SELECT value FROM kv_meta WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO kv_meta (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, now);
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
    const rows = this.db.prepare('SELECT * FROM partners').all() as Array<Record<string, unknown>>;
    const himRow = rows.find((r) => r.role === 'him')!;
    const herRow = rows.find((r) => r.role === 'her')!;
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
    this.db
      .prepare(
        `UPDATE partners
         SET nickname = ?, avatar_url = ?, city = ?, lat = ?, lng = ?, weather_text = ?, temp_c = ?, status_emoji = ?, status_text = ?, updated_at = ?
         WHERE role = ?`
      )
      .run(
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
      );
    return next;
  }

  async listPokes(limit = 15): Promise<PokeRecord[]> {
    const rows = this.db
      .prepare('SELECT id, from_role, message, created_at FROM pokes ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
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
    this.db
      .prepare('INSERT INTO pokes (id, from_role, message, created_at) VALUES (?, ?, ?, ?)')
      .run(poke.id, poke.fromRole, poke.message ?? null, poke.createdAt);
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
    fs.writeFileSync(path.join(this.mediaDir, mainName), params.mainBytes);

    let thumbName: string | null = null;
    if (params.thumbBytes && params.thumbBytes.length > 0) {
      thumbName = `${params.id}_thumb.jpg`;
      fs.writeFileSync(path.join(this.mediaDir, thumbName), params.thumbBytes);
    }

    this.db
      .prepare(
        `INSERT INTO media_files (id, kind, mime_type, file_path, thumb_path, duration_sec, width, height, uploader_role, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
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
      );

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
    const r = this.db.prepare('SELECT * FROM media_files WHERE id = ?').get(id) as Record<string, unknown> | undefined;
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
    const safeName = path.basename(objectPath);
    const fullPath = path.join(this.mediaDir, safeName);
    if (!fs.existsSync(fullPath)) return null;
    const data = new Uint8Array(fs.readFileSync(fullPath));
    const ext = path.extname(safeName).toLowerCase();
    const mimeType =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.m4a' || ext === '.mp4'
            ? 'audio/mp4'
            : ext === '.wav'
              ? 'audio/wav'
              : ext === '.webm'
                ? 'audio/webm'
                : 'image/jpeg';
    return { data, mimeType };
  }

  private async hydrateMediaMap(ids: string[]): Promise<Map<string, MediaRecord>> {
    const map = new Map<string, MediaRecord>();
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return map;
    for (const id of unique) {
      const rec = await this.getMediaRecord(id);
      if (rec) {
        map.set(id, {
          id: rec.id,
          kind: rec.kind,
          mimeType: rec.mimeType,
          url: rec.url,
          thumbUrl: rec.thumbUrl,
          durationSec: rec.durationSec,
          width: rec.width,
          height: rec.height,
          uploaderRole: rec.uploaderRole,
          createdAt: rec.createdAt
        });
      }
    }
    return map;
  }

  async listDailyPosts(limit = 50): Promise<DailyPost[]> {
    const rows = this.db
      .prepare('SELECT * FROM daily_posts ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    const allMediaIds: string[] = [];
    for (const r of rows) {
      const mids = JSON.parse(String(r.media_ids_json || '[]')) as string[];
      allMediaIds.push(...mids);
      if (r.audio_id) allMediaIds.push(String(r.audio_id));
    }
    const mediaMap = await this.hydrateMediaMap(allMediaIds);

    const commentRows = this.db
      .prepare('SELECT * FROM daily_comments ORDER BY created_at ASC')
      .all() as Array<Record<string, unknown>>;
    const commentsByPost = new Map<string, DailyComment[]>();
    for (const c of commentRows) {
      const pid = String(c.post_id);
      const list = commentsByPost.get(pid) ?? [];
      list.push({
        id: String(c.id),
        postId: pid,
        authorRole: c.author_role as PartnerRole,
        content: String(c.content),
        createdAt: Number(c.created_at)
      });
      commentsByPost.set(pid, list);
    }

    return rows.map((r) => {
      const mids = JSON.parse(String(r.media_ids_json || '[]')) as string[];
      const media = mids.map((id) => mediaMap.get(id)).filter((m): m is MediaRecord => Boolean(m));
      const audio = r.audio_id ? mediaMap.get(String(r.audio_id)) ?? null : null;
      return {
        id: String(r.id),
        authorRole: r.author_role as PartnerRole,
        content: String(r.content),
        media,
        audio,
        city: (r.city as string | null) ?? null,
        reactions: JSON.parse(String(r.reactions_json || '[]')) as DailyReaction[],
        comments: commentsByPost.get(String(r.id)) ?? [],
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
    this.db
      .prepare(
        `INSERT INTO daily_posts (id, author_role, content, media_ids_json, audio_id, city, reactions_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?)`
      )
      .run(
        id,
        params.authorRole,
        params.content,
        JSON.stringify(params.mediaIds),
        params.audioId ?? null,
        params.city ?? null,
        now,
        now
      );
    const list = await this.listDailyPosts(1);
    return list[0];
  }

  async toggleDailyReaction(postId: string, role: PartnerRole, emoji: string): Promise<DailyReaction[]> {
    const row = this.db.prepare('SELECT reactions_json FROM daily_posts WHERE id = ?').get(postId) as
      | { reactions_json: string }
      | undefined;
    if (!row) return [];
    const current = JSON.parse(row.reactions_json || '[]') as DailyReaction[];
    const idx = current.findIndex((item) => item.role === role && item.emoji === emoji);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push({ role, emoji });
    }
    this.db
      .prepare('UPDATE daily_posts SET reactions_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(current), Date.now(), postId);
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
    this.db
      .prepare('INSERT INTO daily_comments (id, post_id, author_role, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(comment.id, comment.postId, comment.authorRole, comment.content, comment.createdAt);
    return comment;
  }

  async deleteDailyPost(postId: string): Promise<void> {
    this.db.prepare('DELETE FROM daily_comments WHERE post_id = ?').run(postId);
    this.db.prepare('DELETE FROM daily_posts WHERE id = ?').run(postId);
  }

  async listMeetups(): Promise<Meetup[]> {
    const rows = this.db
      .prepare(
        `SELECT m.*, (SELECT COUNT(*) FROM scrapbook_pages p WHERE p.meetup_id = m.id) AS page_count
         FROM meetups m
         ORDER BY m.meet_date DESC, m.meet_number DESC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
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
    const maxRow = this.db.prepare('SELECT COALESCE(MAX(meet_number), 0) as m FROM meetups').get() as { m: number };
    const meetNumber = Number(maxRow.m) + 1;

    this.db
      .prepare(
        `INSERT INTO meetups (id, meet_number, title, meet_date, end_date, city, cover_media_id, summary, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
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
      );

    // Automatically create a blank starter scrapbook page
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
    this.db
      .prepare(
        `INSERT INTO scrapbook_pages (id, meetup_id, page_index, paper_theme, items_json, updated_by, version, updated_at)
         VALUES (?, ?, 0, 'cream', ?, 'him', 1, ?)`
      )
      .run(createId('pg'), id, JSON.stringify(starterItems), now);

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
    const next: Meetup = {
      ...existing,
      ...patch,
      updatedAt: Date.now()
    };
    this.db
      .prepare(
        `UPDATE meetups
         SET meet_number = ?, title = ?, meet_date = ?, end_date = ?, city = ?, cover_media_id = ?, summary = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        next.meetNumber,
        next.title,
        next.meetDate,
        next.endDate ?? null,
        next.city ?? null,
        next.coverMediaId ?? null,
        next.summary ?? null,
        next.updatedAt,
        id
      );
    return next;
  }

  async deleteMeetup(id: string): Promise<void> {
    this.db.prepare('DELETE FROM scrapbook_pages WHERE meetup_id = ?').run(id);
    this.db.prepare('DELETE FROM meetups WHERE id = ?').run(id);
  }

  async listScrapbookPages(meetupId: string): Promise<ScrapbookPage[]> {
    const rows = this.db
      .prepare('SELECT * FROM scrapbook_pages WHERE meetup_id = ? ORDER BY page_index ASC')
      .all(meetupId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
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
    pages: Array<{
      id: string;
      pageIndex: number;
      paperTheme: PaperTheme;
      items: CanvasItem[];
      version?: number;
    }>,
    updatedBy: PartnerRole
  ): Promise<ScrapbookPage[]> {
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare('DELETE FROM scrapbook_pages WHERE meetup_id = ?').run(meetupId);
      const stmt = this.db.prepare(
        `INSERT INTO scrapbook_pages (id, meetup_id, page_index, paper_theme, items_json, updated_by, version, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      pages.forEach((p, idx) => {
        stmt.run(
          p.id || createId('pg'),
          meetupId,
          idx,
          p.paperTheme || 'cream',
          JSON.stringify(p.items || []),
          updatedBy,
          (p.version ?? 0) + 1,
          now
        );
      });
      this.db.prepare('UPDATE meetups SET updated_at = ? WHERE id = ?').run(now, meetupId);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
    return this.listScrapbookPages(meetupId);
  }

  async savePushSubscription(endpoint: string, role: PartnerRole, subJson: string): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, role, sub_json, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET role = excluded.role, sub_json = excluded.sub_json`
      )
      .run(endpoint, role, subJson, Date.now());
  }

  async listPushSubscriptions(targetRole?: PartnerRole): Promise<Array<{ endpoint: string; role: PartnerRole; subJson: string }>> {
    const rows = targetRole
      ? (this.db.prepare('SELECT endpoint, role, sub_json FROM push_subscriptions WHERE role = ?').all(targetRole) as Array<Record<string, unknown>>)
      : (this.db.prepare('SELECT endpoint, role, sub_json FROM push_subscriptions').all() as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      endpoint: String(r.endpoint),
      role: r.role as PartnerRole,
      subJson: String(r.sub_json)
    }));
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    this.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  }

  async listWishes(): Promise<WishItem[]> {
    const rows = this.db
      .prepare('SELECT id, title, is_done, done_date, created_by, created_at FROM wishes ORDER BY is_done ASC, created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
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
    this.db
      .prepare(
        `INSERT INTO wishes (id, title, is_done, done_date, created_by, created_at)
         VALUES (?, ?, 0, NULL, ?, ?)`
      )
      .run(wish.id, wish.title, wish.createdBy, wish.createdAt);
    return wish;
  }

  async toggleWish(id: string): Promise<WishItem | null> {
    const row = this.db
      .prepare('SELECT id, title, is_done, done_date, created_by, created_at FROM wishes WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    const nextDone = Number(row.is_done) ? 0 : 1;
    const doneDate = nextDone ? new Date().toISOString().slice(0, 10) : null;
    this.db.prepare('UPDATE wishes SET is_done = ?, done_date = ? WHERE id = ?').run(nextDone, doneDate, id);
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
    this.db.prepare('DELETE FROM wishes WHERE id = ?').run(id);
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
      {
        name: 'sweet-backup.json',
        data: encoder.encode(JSON.stringify(snapshot, null, 2))
      }
    ];

    if (fs.existsSync(this.mediaDir)) {
      const files = fs.readdirSync(this.mediaDir);
      for (const file of files) {
        const full = path.join(this.mediaDir, file);
        if (fs.statSync(full).isFile()) {
          entries.push({
            name: `media/${file}`,
            data: new Uint8Array(fs.readFileSync(full))
          });
        }
      }
    }

    return entries;
  }
}
