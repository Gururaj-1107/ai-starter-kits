CREATE TABLE reviewers (user_id TEXT PRIMARY KEY NOT NULL);

CREATE TABLE approval_requests (
  id TEXT PRIMARY KEY NOT NULL,
  requester_id TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  decided_by TEXT,
  decided_at TEXT,
  CHECK (decided_by IS NULL OR decided_by <> requester_id),
  CHECK ((status = 'pending' AND decided_by IS NULL AND decided_at IS NULL)
      OR (status <> 'pending' AND decided_by IS NOT NULL AND decided_at IS NOT NULL))
);

CREATE INDEX approval_requests_requester ON approval_requests (requester_id, created_at DESC);
CREATE INDEX approval_requests_queue ON approval_requests (status, created_at);
PRAGMA user_version = 1;
