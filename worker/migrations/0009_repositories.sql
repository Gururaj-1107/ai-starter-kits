CREATE TABLE IF NOT EXISTS repo_entries (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 creator TEXT NOT NULL, repo TEXT NOT NULL COLLATE NOCASE, sha TEXT NOT NULL,
 data TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
 note TEXT NOT NULL DEFAULT '', reviewer TEXT, updated INTEGER NOT NULL,
 featured INTEGER NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 0,
 UNIQUE(repo,sha)
);
CREATE INDEX IF NOT EXISTS repo_queue ON repo_entries(status,updated);
CREATE INDEX IF NOT EXISTS repo_owner ON repo_entries(owner,updated);
CREATE INDEX IF NOT EXISTS repo_creator ON repo_entries(creator,status);
CREATE TABLE IF NOT EXISTS repo_events (
 entry TEXT NOT NULL REFERENCES repo_entries(id) ON DELETE CASCADE, revision INTEGER NOT NULL,
 actor TEXT NOT NULL, state TEXT NOT NULL, note TEXT NOT NULL, sha TEXT NOT NULL, at INTEGER NOT NULL,
 PRIMARY KEY(entry,revision)
);
CREATE TRIGGER IF NOT EXISTS repo_created AFTER INSERT ON repo_entries BEGIN
 INSERT INTO repo_events VALUES(NEW.id,NEW.revision,NEW.owner,NEW.status,NEW.note,NEW.sha,NEW.updated);
END;
CREATE TRIGGER IF NOT EXISTS repo_changed AFTER UPDATE OF revision ON repo_entries BEGIN
 INSERT INTO repo_events VALUES(NEW.id,NEW.revision,COALESCE(NEW.reviewer,NEW.owner),NEW.status,NEW.note,NEW.sha,NEW.updated);
END;
CREATE TABLE IF NOT EXISTS repo_limits (bucket TEXT PRIMARY KEY, minute INTEGER NOT NULL, n INTEGER NOT NULL);
