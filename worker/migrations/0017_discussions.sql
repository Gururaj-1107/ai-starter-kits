CREATE UNIQUE INDEX studio_alias ON studio_people(substr(handle,1,12));
CREATE TABLE discussions(
 id TEXT PRIMARY KEY, target TEXT NOT NULL, author TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 parent TEXT REFERENCES discussions(id) ON DELETE CASCADE, body TEXT NOT NULL, support TEXT,
 created INTEGER NOT NULL, updated INTEGER NOT NULL, pinned INTEGER DEFAULT 0,
 accepted TEXT, official INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0
);
CREATE INDEX discussion_threads ON discussions(target,parent,created);
CREATE INDEX discussion_solution ON discussions(accepted);
CREATE INDEX discussion_actor ON discussions(author,created);
CREATE TABLE discussion_votes(
 actor TEXT REFERENCES user(id) ON DELETE CASCADE, comment TEXT REFERENCES discussions(id) ON DELETE CASCADE, PRIMARY KEY(comment,actor)
);
CREATE TABLE discussion_reports(
 actor TEXT REFERENCES user(id) ON DELETE CASCADE, comment TEXT REFERENCES discussions(id) ON DELETE CASCADE,
 reason TEXT NOT NULL, PRIMARY KEY(comment,actor)
);
CREATE TABLE discussion_history(
 id INTEGER PRIMARY KEY, comment TEXT, reviewer TEXT REFERENCES user(id) ON DELETE SET NULL,
 decision TEXT NOT NULL, stamp INTEGER NOT NULL
);
CREATE TABLE discussion_filters(
 actor TEXT REFERENCES user(id) ON DELETE CASCADE, peer TEXT REFERENCES user(id) ON DELETE CASCADE,
 mode TEXT NOT NULL, PRIMARY KEY(actor,peer)
);
CREATE INDEX discussion_peer ON discussion_filters(peer,actor);
CREATE TABLE alert_settings(actor TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, disabled TEXT NOT NULL);
CREATE TABLE alerts(
 id INTEGER PRIMARY KEY AUTOINCREMENT, recipient TEXT REFERENCES user(id) ON DELETE CASCADE,
 actor TEXT REFERENCES user(id) ON DELETE CASCADE, kind TEXT NOT NULL, target TEXT NOT NULL, thread TEXT NOT NULL DEFAULT '',
 stamp INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX inbox ON alerts(recipient,seen,id);
CREATE TRIGGER alert_filter BEFORE INSERT ON alerts WHEN
 NEW.recipient IS NULL OR NEW.actor=NEW.recipient OR
 EXISTS(SELECT 1 FROM alert_settings WHERE actor=NEW.recipient AND instr(disabled,'"'||NEW.kind||'"')>0) OR
 EXISTS(SELECT 1 FROM discussion_filters WHERE (actor=NEW.recipient AND peer=NEW.actor) OR
 (mode='block' AND actor=NEW.actor AND peer=NEW.recipient))
 BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER alert_trim AFTER INSERT ON alerts BEGIN
 DELETE FROM alerts WHERE id IN (SELECT id FROM alerts WHERE recipient=NEW.recipient ORDER BY id DESC LIMIT -1 OFFSET 200);
END;
CREATE TRIGGER alert_activity AFTER INSERT ON studio_activity WHEN NEW.kind IN ('star','follow') BEGIN
 INSERT INTO alerts(recipient,actor,kind,target,stamp)
 SELECT CASE WHEN NEW.kind='star' THEN (SELECT owner FROM studio_feed WHERE id=NEW.target)
 ELSE (SELECT owner FROM studio_people WHERE handle=NEW.target) END,NEW.actor,NEW.kind,NEW.target,NEW.stamp
 WHERE NOT EXISTS(SELECT 1 FROM alerts WHERE actor=NEW.actor AND kind=NEW.kind AND target=NEW.target AND stamp>NEW.stamp-86400000);
END;
CREATE TRIGGER alert_review AFTER INSERT ON studio_history WHEN NEW.decision IN ('approve','changes','reject','suspend','restore') BEGIN
 INSERT INTO alerts(recipient,actor,kind,target,stamp)
 SELECT owner,NEW.actor,'review',NEW.post,NEW.stamp FROM studio_posts WHERE id=NEW.post;
END;
CREATE TRIGGER alert_publication AFTER INSERT ON studio_history WHEN NEW.decision='approve' BEGIN
 INSERT INTO alerts(recipient,actor,kind,target,stamp)
 SELECT a.actor,p.owner,'published',NEW.post,NEW.stamp FROM studio_posts p JOIN studio_people m ON m.owner=p.owner
 JOIN studio_activity a ON a.target=m.handle AND a.kind='follow' WHERE p.id=NEW.post AND NEW.decision='approve';
END;
CREATE TRIGGER discussion_delete AFTER DELETE ON discussions BEGIN
 UPDATE discussions SET accepted=NULL,official=0 WHERE accepted=OLD.id;
 DELETE FROM alerts WHERE thread=OLD.id;
END;
CREATE TRIGGER discussion_post_delete AFTER DELETE ON studio_posts BEGIN
 DELETE FROM discussions WHERE target=OLD.id;
 DELETE FROM alerts WHERE target=OLD.id;
END;
CREATE TRIGGER discussion_repo_delete AFTER DELETE ON repo_entries BEGIN
 DELETE FROM discussions WHERE target='repo-'||OLD.id;
 DELETE FROM alerts WHERE target='repo-'||OLD.id;
END;
CREATE TRIGGER discussion_archive_delete AFTER DELETE ON community_listings BEGIN
 DELETE FROM discussions WHERE target='zip-'||OLD.id;
 DELETE FROM alerts WHERE target='zip-'||OLD.id;
END;
