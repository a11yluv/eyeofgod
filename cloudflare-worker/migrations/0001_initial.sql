CREATE TABLE IF NOT EXISTS archive_queue (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('visitors','crawler','bots','errors','audit')),
  encrypted INTEGER NOT NULL CHECK (encrypted IN (0,1)),
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_archive_queue_category_created
  ON archive_queue(category, created_at);

CREATE TABLE IF NOT EXISTS token_fingerprints (
  fingerprint TEXT PRIMARY KEY,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  seen_count INTEGER NOT NULL DEFAULT 1 CHECK (seen_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_token_fingerprints_last_seen
  ON token_fingerprints(last_seen_at);
