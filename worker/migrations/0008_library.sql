CREATE TABLE IF NOT EXISTS workspace_library (
 owner_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('favorites','collections')),
 version INTEGER NOT NULL DEFAULT 1,
 payload TEXT NOT NULL,
 PRIMARY KEY(owner_id,kind)
);
