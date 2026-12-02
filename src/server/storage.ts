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

export interface StoredMediaObject {
  data: Uint8Array;
  mimeType: string;
}

export interface BackupEntry {
  name: string;
  data: Uint8Array;
}

export interface StorageAdapter {
  ensureInitialized(): Promise<void>;

  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;

  getSettings(): Promise<CoupleSettings>;
  updateSettings(patch: Partial<CoupleSettings>): Promise<CoupleSettings>;

  getPartners(): Promise<{ him: PartnerProfile; her: PartnerProfile }>;
  updatePartner(role: PartnerRole, patch: Partial<PartnerProfile>): Promise<PartnerProfile>;

  listPokes(limit?: number): Promise<PokeRecord[]>;
  addPoke(fromRole: PartnerRole, message?: string): Promise<PokeRecord>;

  saveMedia(params: {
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
  }): Promise<MediaRecord>;

  getMediaRecord(id: string): Promise<(MediaRecord & { filePath: string; thumbPath?: string | null }) | null>;
  readMediaBytes(objectPath: string): Promise<StoredMediaObject | null>;

  listDailyPosts(limit?: number): Promise<DailyPost[]>;
  createDailyPost(params: {
    authorRole: PartnerRole;
    content: string;
    mediaIds: string[];
    audioId?: string | null;
    city?: string | null;
  }): Promise<DailyPost>;
  toggleDailyReaction(postId: string, role: PartnerRole, emoji: string): Promise<DailyReaction[]>;
  addDailyComment(postId: string, authorRole: PartnerRole, content: string): Promise<DailyComment>;
  deleteDailyPost(postId: string): Promise<void>;

  listMeetups(): Promise<Meetup[]>;
  createMeetup(params: {
    title: string;
    meetDate: string;
    endDate?: string | null;
    city?: string | null;
    coverMediaId?: string | null;
    summary?: string | null;
  }): Promise<Meetup>;
  updateMeetup(
    id: string,
    patch: Partial<Pick<Meetup, 'title' | 'meetDate' | 'endDate' | 'city' | 'coverMediaId' | 'summary' | 'meetNumber'>>
  ): Promise<Meetup | null>;
  deleteMeetup(id: string): Promise<void>;

  listScrapbookPages(meetupId: string): Promise<ScrapbookPage[]>;
  saveScrapbookPages(
    meetupId: string,
    pages: Array<{
      id: string;
      pageIndex: number;
      paperTheme: PaperTheme;
      items: CanvasItem[];
      version?: number;
    }>,
    updatedBy: PartnerRole
  ): Promise<ScrapbookPage[]>;

  savePushSubscription(endpoint: string, role: PartnerRole, subJson: string): Promise<void>;
  listPushSubscriptions(targetRole?: PartnerRole): Promise<Array<{ endpoint: string; role: PartnerRole; subJson: string }>>;
  deletePushSubscription(endpoint: string): Promise<void>;

  listWishes(): Promise<WishItem[]>;
  createWish(title: string, createdBy: PartnerRole): Promise<WishItem>;
  toggleWish(id: string): Promise<WishItem | null>;
  deleteWish(id: string): Promise<void>;

  exportBackupEntries(): Promise<BackupEntry[]>;
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function createId(prefix = ''): string {
  const uuid = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return prefix ? `${prefix}_${uuid}` : uuid;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
