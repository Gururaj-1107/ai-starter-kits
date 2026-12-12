BEGIN;
CREATE TABLE findings (
 id INTEGER PRIMARY KEY, title TEXT NOT NULL, location TEXT NOT NULL, severity TEXT NOT NULL,
 duplicate_of INTEGER REFERENCES findings(id), verification TEXT, CHECK(duplicate_of IS NULL OR verification IS NULL)
);
PRAGMA user_version=1;
COMMIT;
