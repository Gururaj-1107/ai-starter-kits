BEGIN;
CREATE TABLE grants (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  due_on TEXT NOT NULL,
  document_ready INTEGER NOT NULL DEFAULT 0 CHECK(document_ready IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','awarded','declined'))
) STRICT;
CREATE TABLE grant_history (
  id INTEGER PRIMARY KEY,
  grant_id INTEGER NOT NULL REFERENCES grants(id),
  status TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX grant_history_grant ON grant_history(grant_id,id);
CREATE TRIGGER grant_created AFTER INSERT ON grants
BEGIN INSERT INTO grant_history(grant_id,status) VALUES (NEW.id,NEW.status); END;
CREATE TRIGGER grant_changed AFTER UPDATE OF status ON grants WHEN OLD.status <> NEW.status
BEGIN INSERT INTO grant_history(grant_id,status) VALUES (NEW.id,NEW.status); END;
PRAGMA user_version = 1;
COMMIT;
