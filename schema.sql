-- Sweet 异地恋专属小屋通用数据库结构 (兼容 Node node:sqlite 与 Cloudflare D1)

CREATE TABLE IF NOT EXISTS kv_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS partners (
  role TEXT PRIMARY KEY, -- 'him' | 'her'
  nickname TEXT NOT NULL,
  avatar_url TEXT,
  city TEXT,
  lat REAL,
  lng REAL,
  weather_text TEXT,
  temp_c REAL,
  status_emoji TEXT,
  status_text TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pokes (
  id TEXT PRIMARY KEY,
  from_role TEXT NOT NULL,
  message TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS media_files (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL, -- 'image' | 'audio'
  mime_type TEXT NOT NULL,
  file_path TEXT NOT NULL,
  thumb_path TEXT,
  duration_sec REAL,
  width INTEGER,
  height INTEGER,
  live_video_key TEXT, -- 预留二期：实况图动态视频伴侣
  uploader_role TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_posts (
  id TEXT PRIMARY KEY,
  author_role TEXT NOT NULL,
  content TEXT NOT NULL,
  media_ids_json TEXT NOT NULL,
  audio_id TEXT,
  city TEXT,
  reactions_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  author_role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS meetups (
  id TEXT PRIMARY KEY,
  meet_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  meet_date TEXT NOT NULL,
  end_date TEXT,
  city TEXT,
  cover_media_id TEXT,
  summary TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS scrapbook_pages (
  id TEXT PRIMARY KEY,
  meetup_id TEXT NOT NULL,
  page_index INTEGER NOT NULL,
  paper_theme TEXT NOT NULL, -- 'cream' | 'grid' | 'kraft' | 'lined' | 'dots'
  items_json TEXT NOT NULL,
  updated_by TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  sub_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- ============================================================
-- 二期预留扩展表（建表就绪，二期零迁移成本）
-- ============================================================

CREATE TABLE IF NOT EXISTS wishes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT,
  is_done INTEGER NOT NULL DEFAULT 0,
  done_date TEXT,
  photo_media_id TEXT,
  note TEXT,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS time_letters (
  id TEXT PRIMARY KEY,
  from_role TEXT NOT NULL,
  to_role TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  unlock_date TEXT NOT NULL,
  is_opened INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS fund_entries (
  id TEXT PRIMARY KEY,
  author_role TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  note TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_daily_posts_created ON daily_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_comments_post ON daily_comments(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_scrapbook_pages_meetup ON scrapbook_pages(meetup_id, page_index ASC);
CREATE INDEX IF NOT EXISTS idx_pokes_created ON pokes(created_at DESC);
