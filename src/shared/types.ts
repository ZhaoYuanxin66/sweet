export type PartnerRole = 'him' | 'her';

export type PaperTheme = 'cream' | 'grid' | 'kraft' | 'lined' | 'dots';

export type PhotoFrameStyle = 'polaroid' | 'rounded' | 'stamp' | 'none';

export type TextBgStyle = 'none' | 'tape' | 'note' | 'pill';

export type StickerType =
  | 'washi-yellow'
  | 'washi-peach'
  | 'washi-sage'
  | 'heart-doodle'
  | 'ticket-stub'
  | 'sparkle'
  | 'coffee'
  | 'plane';

export interface CanvasItemBase {
  id: string;
  type: 'photo' | 'text' | 'sticker' | 'audio';
  x: number; // 0..100 (% of canvas width)
  y: number; // 0..100 (% of canvas height)
  width: number; // 8..95 (% of canvas width)
  rotation: number; // degrees (-180..180)
  zIndex: number;
}

export interface PhotoCanvasItem extends CanvasItemBase {
  type: 'photo';
  mediaId: string;
  frameStyle: PhotoFrameStyle;
  caption?: string;
}

export interface TextCanvasItem extends CanvasItemBase {
  type: 'text';
  text: string;
  color: string;
  fontScale: number; // percentage of canvas width, e.g. 4.2
  bgStyle: TextBgStyle;
  align?: 'left' | 'center' | 'right';
}

export interface StickerCanvasItem extends CanvasItemBase {
  type: 'sticker';
  stickerType: StickerType;
}

export interface AudioCanvasItem extends CanvasItemBase {
  type: 'audio';
  mediaId: string;
  durationSec: number;
  label?: string;
}

export type CanvasItem =
  | PhotoCanvasItem
  | TextCanvasItem
  | StickerCanvasItem
  | AudioCanvasItem;

export interface ScrapbookPage {
  id: string;
  meetupId: string;
  pageIndex: number;
  paperTheme: PaperTheme;
  items: CanvasItem[];
  updatedBy?: PartnerRole | null;
  version: number;
  updatedAt: number;
}

export interface Meetup {
  id: string;
  meetNumber: number;
  title: string;
  meetDate: string; // YYYY-MM-DD
  endDate?: string | null;
  city?: string | null;
  coverMediaId?: string | null;
  summary?: string | null;
  pageCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PartnerProfile {
  role: PartnerRole;
  nickname: string;
  avatarUrl?: string | null;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  weatherText?: string | null;
  tempC?: number | null;
  statusEmoji?: string | null;
  statusText?: string | null;
  updatedAt: number;
}

export interface CoupleSettings {
  houseName: string;
  anniversaryDate: string; // YYYY-MM-DD
  nextMeetDate: string | null;
  lastMeetDate: string | null;
  vapidPublicKey?: string | null;
}

export interface MediaRecord {
  id: string;
  kind: 'image' | 'audio';
  mimeType: string;
  url: string;
  thumbUrl?: string | null;
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  uploaderRole: PartnerRole;
  createdAt: number;
}

export interface DailyComment {
  id: string;
  postId: string;
  authorRole: PartnerRole;
  content: string;
  createdAt: number;
}

export interface DailyReaction {
  role: PartnerRole;
  emoji: string;
}

export interface DailyPost {
  id: string;
  authorRole: PartnerRole;
  content: string;
  media: MediaRecord[];
  audio?: MediaRecord | null;
  city?: string | null;
  reactions: DailyReaction[];
  comments: DailyComment[];
  createdAt: number;
  updatedAt: number;
}

export interface PokeRecord {
  id: string;
  fromRole: PartnerRole;
  message?: string | null;
  createdAt: number;
}

export interface WishItem {
  id: string;
  title: string;
  isDone: boolean;
  doneDate?: string | null;
  createdBy: PartnerRole;
  createdAt: number;
}

export interface BootstrapPayload {
  settings: CoupleSettings;
  partners: {
    him: PartnerProfile;
    her: PartnerProfile;
  };
  recentPokes: PokeRecord[];
  dailyPosts: DailyPost[];
  meetups: Meetup[];
  wishes: WishItem[];
  distanceKm: number | null;
  isReunited: boolean;
}
