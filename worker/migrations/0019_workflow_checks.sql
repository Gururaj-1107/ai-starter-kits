CREATE TABLE studio_checks(
 post TEXT NOT NULL REFERENCES studio_posts(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, reviewer TEXT REFERENCES user(id) ON DELETE SET NULL,
 outcome TEXT NOT NULL CHECK(outcome IN ('passed','failed')),
 environment TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(post,revision)
);
