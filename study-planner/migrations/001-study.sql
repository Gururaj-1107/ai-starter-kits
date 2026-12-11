BEGIN;
CREATE TABLE assignments (id INTEGER PRIMARY KEY, title TEXT NOT NULL, due_on TEXT NOT NULL) STRICT;
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id),
  on_date TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 5 AND 480),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
) STRICT;
PRAGMA user_version = 1;
COMMIT;
