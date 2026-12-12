BEGIN;
CREATE TABLE papers (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  doi TEXT UNIQUE,
  topic TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'queued' CHECK (stage IN ('queued','reading','annotated')),
  notes TEXT NOT NULL DEFAULT ''
) STRICT;
PRAGMA user_version = 1;
COMMIT;
