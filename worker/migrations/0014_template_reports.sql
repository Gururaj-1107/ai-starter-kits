CREATE TABLE community_reports (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES community_submissions(id) ON DELETE CASCADE,
  reporter TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('setup','workflow','documentation','other')),
  note TEXT NOT NULL CHECK(length(note) BETWEEN 5 AND 500),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by TEXT,
  UNIQUE(submission_id, reporter)
);
CREATE INDEX community_reports_status ON community_reports(resolved_at, created_at);
