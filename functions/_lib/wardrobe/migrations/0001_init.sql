-- Wardrobe stage 1. Apply once to the D1 database bound as WARDROBE_DB.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  tag_model TEXT NOT NULL DEFAULT 'claude-sonnet-5-6',
  created_at TEXT NOT NULL
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_key TEXT NOT NULL,
  name TEXT,
  type TEXT,
  subtype TEXT,
  primary_color TEXT,
  colors TEXT NOT NULL DEFAULT '[]',
  pattern TEXT,
  material TEXT,
  weight TEXT,
  sleeve TEXT,
  formality TEXT,
  styles TEXT NOT NULL DEFAULT '[]',
  seasons TEXT NOT NULL DEFAULT '[]',
  fit TEXT,
  brand TEXT,
  notes TEXT,
  favorite INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'untagged' CHECK (status IN ('untagged', 'tagged', 'failed')),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, upload_key)
);

-- position 0 is the main photo
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX photos_item ON photos (item_id, position);
CREATE INDEX photos_user ON photos (user_id);
