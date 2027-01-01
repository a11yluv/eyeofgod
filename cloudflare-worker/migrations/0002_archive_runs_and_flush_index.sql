CREATE INDEX IF NOT EXISTS idx_archive_queue_flush
  ON archive_queue(category, encrypted, created_at, id);

CREATE TABLE IF NOT EXISTS archive_runs (
  id TEXT PRIMARY KEY,
  trigger TEXT NOT NULL CHECK (trigger IN ('scheduled', 'manual')),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failed')),
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  archive_count INTEGER NOT NULL DEFAULT 0 CHECK (archive_count >= 0),
  record_count INTEGER NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  error_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_archive_runs_finished
  ON archive_runs(finished_at DESC);
