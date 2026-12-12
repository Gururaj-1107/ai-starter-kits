BEGIN;
CREATE TABLE entries (
  id INTEGER PRIMARY KEY,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income','expense')),
  cents INTEGER NOT NULL CHECK (cents BETWEEN 1 AND 100000000),
  posted_on TEXT NOT NULL,
  demo_key TEXT UNIQUE
) STRICT;
CREATE INDEX entries_date ON entries(posted_on);
PRAGMA user_version = 1;
COMMIT;
