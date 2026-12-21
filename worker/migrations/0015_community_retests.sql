CREATE TABLE community_retests (
  submission_id TEXT PRIMARY KEY REFERENCES community_submissions(id) ON DELETE CASCADE,
  digest TEXT NOT NULL,
  environment TEXT NOT NULL CHECK(environment IN ('Windows','Linux','macOS')),
  outcome TEXT NOT NULL CHECK(outcome IN ('passed','failed')),
  reviewer_id TEXT NOT NULL,
  tested_at INTEGER NOT NULL
);
