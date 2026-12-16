import type {
  BootstrapPayload,
  CoupleSettings,
  DailyComment,
  DailyPost,
  DailyReaction,
  MediaRecord,
  Meetup,
  PaperTheme,
  CanvasItem,
  PartnerProfile,
  PartnerRole,
  PokeRecord,
  ScrapbookPage,
  WishItem
} from '../../shared/types.js';

const PASSCODE_KEY = 'sweet_passcode';
const ROLE_KEY = 'sweet_my_role';

export function getStoredPasscode(): string {
  return localStorage.getItem(PASSCODE_KEY) || '';
}

export function setStoredPasscode(code: string): void {
  localStorage.setItem(PASSCODE_KEY, code);
}

export function getStoredRole(): PartnerRole | null {
  const val = localStorage.getItem(ROLE_KEY);
  return val === 'him' || val === 'her' ? val : null;
}

export function setStoredRole(role: PartnerRole): void {
  localStorage.setItem(ROLE_KEY, role);
}

export function clearAuthSession(): void {
  localStorage.removeItem(PASSCODE_KEY);
  localStorage.removeItem(ROLE_KEY);
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  const passcode = getStoredPasscode();
  if (passcode) headers.set('X-Couple-Passcode', passcode);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  verifyPasscode: async (passcode: string) => {
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode })
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || '暗号验证失败');
    }
    return true;
  },

  bootstrap: () => apiFetch<BootstrapPayload>('/api/bootstrap'),

  updateSettings: (patch: Partial<CoupleSettings> & { newPasscode?: string }) =>
    apiFetch<{ settings: CoupleSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch)
    }),

  updatePartner: (role: PartnerRole, patch: Partial<PartnerProfile>) =>
    apiFetch<{
      partner: PartnerProfile;
      partners: { him: PartnerProfile; her: PartnerProfile };
      distanceKm: number | null;
      isReunited: boolean;
    }>(`/api/partners/${role}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    }),

  refreshWeatherAndLocation: (role: PartnerRole, coords?: { lat: number; lng: number } | null) =>
    apiFetch<{
      partners: { him: PartnerProfile; her: PartnerProfile };
      distanceKm: number | null;
      isReunited: boolean;
      myUpdated: boolean;
      otherUpdated: boolean;
      usedGps: boolean;
    }>('/api/weather/refresh', {
      method: 'POST',
      body: JSON.stringify({
        role,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null
      })
    }),

  sendPoke: (fromRole: PartnerRole, message?: string) =>
    apiFetch<{ poke: PokeRecord }>('/api/poke', {
      method: 'POST',
      body: JSON.stringify({ fromRole, message })
    }),

  uploadMedia: async (params: {
    file: Blob;
    filename: string;
    kind: 'image' | 'audio';
    uploaderRole: PartnerRole;
    thumb?: Blob | null;
    durationSec?: number | null;
    width?: number | null;
    height?: number | null;
  }): Promise<MediaRecord> => {
    const form = new FormData();
    form.append('file', params.file, params.filename);
    form.append('kind', params.kind);
    form.append('uploaderRole', params.uploaderRole);
    if (params.thumb) form.append('thumb', params.thumb, 'thumb.jpg');
    if (params.durationSec != null) form.append('durationSec', String(params.durationSec));
    if (params.width != null) form.append('width', String(params.width));
    if (params.height != null) form.append('height', String(params.height));
    const res = await apiFetch<{ media: MediaRecord }>('/api/media/upload', {
      method: 'POST',
      body: form
    });
    return res.media;
  },

  createDailyPost: (payload: {
    authorRole: PartnerRole;
    content: string;
    mediaIds: string[];
    audioId?: string | null;
    city?: string | null;
  }) =>
    apiFetch<{ post: DailyPost }>('/api/daily', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  toggleReaction: (postId: string, role: PartnerRole, emoji: string) =>
    apiFetch<{ reactions: DailyReaction[] }>(`/api/daily/${postId}/react`, {
      method: 'POST',
      body: JSON.stringify({ role, emoji })
    }),

  addComment: (postId: string, authorRole: PartnerRole, content: string) =>
    apiFetch<{ comment: DailyComment }>(`/api/daily/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ authorRole, content })
    }),

  deleteDailyPost: (postId: string) =>
    apiFetch<{ ok: boolean }>(`/api/daily/${postId}`, { method: 'DELETE' }),

  createMeetup: (payload: {
    title: string;
    meetDate: string;
    endDate?: string | null;
    city?: string | null;
    coverMediaId?: string | null;
    summary?: string | null;
  }) =>
    apiFetch<{ meetup: Meetup }>('/api/meetups', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateMeetup: (id: string, patch: Partial<Meetup>) =>
    apiFetch<{ meetup: Meetup }>(`/api/meetups/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    }),

  deleteMeetup: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/meetups/${id}`, { method: 'DELETE' }),

  getScrapbookPages: (meetupId: string) =>
    apiFetch<{
      pages: ScrapbookPage[];
      bookUpdatedAt: number;
      editingLock: { role: PartnerRole; updatedAt: number } | null;
    }>(`/api/meetups/${meetupId}/pages`),

  sendScrapbookEditingHeartbeat: (meetupId: string, role: PartnerRole, active: boolean) =>
    apiFetch<{ ok: boolean }>(`/api/meetups/${meetupId}/editing`, {
      method: 'POST',
      body: JSON.stringify({ role, active })
    }),

  saveScrapbookPages: async (
    meetupId: string,
    pages: Array<{ id: string; pageIndex: number; paperTheme: PaperTheme; items: CanvasItem[]; version?: number }>,
    updatedBy: PartnerRole,
    expectedUpdatedAt?: number,
    force = false
  ): Promise<
    | { ok: true; pages: ScrapbookPage[]; bookUpdatedAt: number }
    | { ok: false; conflict: true; latestPages: ScrapbookPage[]; bookUpdatedAt: number }
  > => {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    const passcode = getStoredPasscode();
    if (passcode) headers.set('X-Couple-Passcode', passcode);
    const res = await fetch(`/api/meetups/${meetupId}/pages`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ pages, updatedBy, expectedUpdatedAt, force })
    });
    if (res.status === 409) {
      const data = (await res.json()) as { latestPages: ScrapbookPage[]; bookUpdatedAt: number };
      return { ok: false, conflict: true, latestPages: data.latestPages, bookUpdatedAt: data.bookUpdatedAt };
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || `保存失败 (${res.status})`);
    }
    const data = (await res.json()) as { pages: ScrapbookPage[]; bookUpdatedAt: number };
    return { ok: true, pages: data.pages, bookUpdatedAt: data.bookUpdatedAt };
  },

  subscribePush: (role: PartnerRole, subscription: PushSubscriptionJSON) =>
    apiFetch<{ ok: boolean }>('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ role, subscription })
    }),

  testPush: (role: PartnerRole) =>
    apiFetch<{ ok: boolean }>('/api/push/test', {
      method: 'POST',
      body: JSON.stringify({ role })
    }),

  getWechatPush: (role: PartnerRole) =>
    apiFetch<{ configured: boolean; provider: 'pushplus' | 'serverchan'; maskedToken: string }>(
      `/api/push/wechat/${role}`
    ),

  saveWechatPush: (role: PartnerRole, provider: 'pushplus' | 'serverchan', token: string, sendTest = true) =>
    apiFetch<{ ok: boolean; configured: boolean; testResult?: { sent: boolean; error?: string } | null }>(
      `/api/push/wechat/${role}`,
      {
        method: 'PUT',
        body: JSON.stringify({ provider, token, sendTest })
      }
    ),

  createWish: (title: string, createdBy: PartnerRole) =>
    apiFetch<{ wish: WishItem }>('/api/wishes', {
      method: 'POST',
      body: JSON.stringify({ title, createdBy })
    }),

  toggleWish: (id: string) =>
    apiFetch<{ wish: WishItem }>(`/api/wishes/${id}/toggle`, {
      method: 'PATCH'
    }),

  deleteWish: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/wishes/${id}`, {
      method: 'DELETE'
    }),

  downloadBackup: async () => {
    const res = await fetch('/api/backup/export', {
      headers: { 'X-Couple-Passcode': getStoredPasscode() }
    });
    if (!res.ok) throw new Error('导出备份失败');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sweet-backup-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
};
