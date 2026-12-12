BEGIN;
CREATE TABLE queue (
  row_id TEXT PRIMARY KEY, content TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
  label TEXT, CHECK(state IN ('pending','deferred','labeled')),
  CHECK((state='labeled' AND label IS NOT NULL) OR (state<>'labeled' AND label IS NULL))
);
PRAGMA user_version=1;
COMMIT;
