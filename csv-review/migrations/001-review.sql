BEGIN;
CREATE TABLE dataset (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  headers TEXT NOT NULL,
  rows TEXT NOT NULL,
  revision INTEGER NOT NULL
) STRICT;
PRAGMA user_version = 1;
COMMIT;
