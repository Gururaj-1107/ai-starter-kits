ALTER TABLE community_submissions ADD COLUMN review_round INTEGER NOT NULL DEFAULT 0;
ALTER TABLE community_submissions ADD COLUMN issues TEXT NOT NULL DEFAULT '[]';
CREATE TABLE community_events (
 id INTEGER PRIMARY KEY, submission_id TEXT NOT NULL REFERENCES community_submissions(id) ON DELETE CASCADE,
 round INTEGER NOT NULL, outcome TEXT NOT NULL, issues TEXT NOT NULL, digest TEXT, occurred INTEGER NOT NULL
);
CREATE INDEX community_event_history ON community_events(submission_id,id);
CREATE TRIGGER community_event AFTER UPDATE OF status ON community_submissions
WHEN OLD.status<>NEW.status
BEGIN
 INSERT INTO community_events(submission_id,round,outcome,issues,digest,occurred)
 VALUES(NEW.id, NEW.review_round, CASE WHEN NEW.rejected_at IS NOT NULL THEN 'rejected' ELSE NEW.status END,
 NEW.issues,(SELECT sha256 FROM community_assets WHERE submission_id=NEW.id AND slot='archive'),NEW.updated_at);
END;
