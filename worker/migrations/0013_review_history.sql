-- Withdrawn storage is reclaimed by the existing private asset cleanup job.
ALTER TABLE community_submissions ADD COLUMN rejected_at INTEGER;
CREATE TABLE community_reviews (
  id INTEGER PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES community_submissions(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX review_by_submission ON community_reviews(submission_id,id);
CREATE TRIGGER remember_review AFTER UPDATE OF status ON community_submissions
WHEN OLD.status='pending' AND (NEW.status IN ('published','changes_requested') OR NEW.rejected_at IS NOT NULL)
BEGIN
  INSERT INTO community_reviews(submission_id,outcome,note,created_at)
  VALUES(NEW.id,CASE WHEN NEW.rejected_at IS NOT NULL THEN 'rejected' ELSE NEW.status END,NEW.review_note,NEW.updated_at);
END;
