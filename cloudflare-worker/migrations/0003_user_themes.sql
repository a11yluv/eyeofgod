CREATE TABLE IF NOT EXISTS user_theme_limits (
  owner_hash TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  write_count INTEGER NOT NULL DEFAULT 0 CHECK (write_count >= 0)
);
CREATE TABLE IF NOT EXISTS user_theme_profiles (
  owner_hash TEXT PRIMARY KEY,
  updated_at TEXT NOT NULL,
  current_bytes INTEGER NOT NULL CHECK (current_bytes >= 0),
  theme_count INTEGER NOT NULL CHECK (theme_count >= 1 AND theme_count <= 13)
);
CREATE TABLE IF NOT EXISTS user_theme_history (
  object_key TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK (bytes >= 0),
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL,
  archived_at TEXT,
  archive_key TEXT,
  cleanup_pending INTEGER NOT NULL DEFAULT 0 CHECK (cleanup_pending IN (0,1))
);
CREATE INDEX IF NOT EXISTS idx_user_theme_history_archive ON user_theme_history(archived_at, created_at);
CREATE INDEX IF NOT EXISTS idx_user_theme_history_cleanup ON user_theme_history(cleanup_pending, created_at);
