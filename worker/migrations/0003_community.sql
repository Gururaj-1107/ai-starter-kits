CREATE TABLE community_listings (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  author TEXT NOT NULL,
  published_id TEXT,
  unlisted INTEGER NOT NULL DEFAULT 0 CHECK (unlisted IN (0, 1)),
  UNIQUE (owner_id, slug)
);

CREATE TABLE community_submissions (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES community_listings(id),
  version TEXT NOT NULL,
  version_rank TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  demo_url TEXT,
  source_url TEXT,
  screenshot_count INTEGER NOT NULL CHECK (screenshot_count BETWEEN 1 AND 3),
  status TEXT NOT NULL CHECK (status IN ('draft','pending','changes_requested','withdrawn','published')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  reviewed_by TEXT,
  review_note TEXT
);
CREATE UNIQUE INDEX community_one_active ON community_submissions(listing_id) WHERE status IN ('draft','pending');
CREATE UNIQUE INDEX community_published_version ON community_submissions(listing_id,version) WHERE status = 'published';
CREATE INDEX community_submission_queue ON community_submissions(status,updated_at,id);
CREATE INDEX community_listing_owner ON community_listings(owner_id,id);

CREATE TABLE community_assets (
  submission_id TEXT NOT NULL REFERENCES community_submissions(id),
  slot TEXT NOT NULL CHECK (slot IN ('archive','1','2','3')),
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size > 0),
  sha256 TEXT NOT NULL,
  PRIMARY KEY (submission_id,slot)
);

CREATE TABLE community_write_limits (
  owner_id TEXT PRIMARY KEY,
  minute INTEGER NOT NULL,
  requests INTEGER NOT NULL
);

CREATE TRIGGER community_publish_revision
AFTER UPDATE OF status ON community_submissions
WHEN NEW.status = 'published' AND OLD.status = 'pending'
BEGIN
  UPDATE community_listings SET published_id = NEW.id, unlisted = 0 WHERE id = NEW.listing_id;
END;
