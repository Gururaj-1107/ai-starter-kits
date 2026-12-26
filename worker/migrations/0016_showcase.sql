CREATE TABLE studio_posts (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 version INTEGER NOT NULL DEFAULT 1, live INTEGER, state TEXT NOT NULL DEFAULT 'draft',
 suspended INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL, published INTEGER
);
CREATE INDEX studio_mine ON studio_posts(owner,updated);
CREATE INDEX studio_queue ON studio_posts(state,updated);
CREATE TABLE studio_versions (
 post TEXT NOT NULL REFERENCES studio_posts(id) ON DELETE CASCADE,
 version INTEGER NOT NULL, data TEXT NOT NULL, cover TEXT, PRIMARY KEY(post,version)
);
CREATE TABLE studio_people (
 owner TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
 handle TEXT UNIQUE NOT NULL DEFAULT (lower(hex(randomblob(16))))
);
INSERT INTO studio_people(owner) SELECT id FROM user;
CREATE TRIGGER studio_person AFTER INSERT ON user BEGIN
 INSERT INTO studio_people(owner) VALUES(NEW.id);
END;
CREATE TABLE studio_activity (
 actor TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, target TEXT NOT NULL,
 kind TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(actor,target,kind)
);
CREATE INDEX studio_counts ON studio_activity(target,kind,stamp);
CREATE TABLE studio_flags (
 actor TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, target TEXT NOT NULL, reason TEXT NOT NULL,
 stamp INTEGER NOT NULL, PRIMARY KEY(actor,target)
);
CREATE TABLE studio_history (
 post TEXT NOT NULL REFERENCES studio_posts(id) ON DELETE CASCADE, version INTEGER NOT NULL,
 actor TEXT REFERENCES user(id) ON DELETE SET NULL, decision TEXT NOT NULL, note TEXT NOT NULL, stamp INTEGER NOT NULL
);
CREATE TABLE studio_limits (actor TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, minute INTEGER, writes INTEGER);
CREATE VIEW studio_feed AS
 SELECT p.id,p.owner,p.live AS revision,p.published AS stamp,'showcase' AS kind,v.data,(v.cover IS NOT NULL) AS image
 FROM studio_posts p JOIN studio_versions v ON v.post=p.id AND v.version=p.live WHERE p.suspended=0
 UNION ALL
 SELECT 'repo-'||id,owner,sha,updated,'repository',json_set(data,'$.repo',repo,'$.name',substr(repo,1,instr(repo,'/')-1)),0
 FROM repo_entries WHERE status='published'
 UNION ALL
 SELECT 'zip-'||l.id,l.owner_id,s.id,s.updated_at,'archive',
 json_object('name',l.author,'title',s.title,'description',s.description,'domain',s.category,
 'stack',json(s.stack),'demo',s.demo_url,'source',s.source_url),0
 FROM community_listings l JOIN community_submissions s ON s.id=l.published_id
 WHERE l.unlisted=0 AND s.status='published';
CREATE TRIGGER studio_remove AFTER DELETE ON studio_posts BEGIN
 DELETE FROM studio_activity WHERE target=OLD.id;
 DELETE FROM studio_flags WHERE target=OLD.id;
END;
CREATE TRIGGER studio_forget AFTER DELETE ON studio_people BEGIN
 DELETE FROM studio_activity WHERE target=OLD.handle;
END;
CREATE TRIGGER studio_repo_remove AFTER DELETE ON repo_entries BEGIN
 DELETE FROM studio_activity WHERE target='repo-'||OLD.id;
 DELETE FROM studio_flags WHERE target='repo-'||OLD.id;
END;
