CREATE TABLE staff_roles (
 user_id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('member','coordinator'))
);
CREATE TABLE IF NOT EXISTS procedures (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), current_revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS procedure_versions (
 procedure_id UUID NOT NULL REFERENCES procedures(id), revision INTEGER NOT NULL,
 title TEXT NOT NULL, body TEXT NOT NULL, published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(procedure_id, revision)
);
CREATE TABLE IF NOT EXISTS acknowledgments (
 procedure_id UUID NOT NULL, revision INTEGER NOT NULL, user_id TEXT NOT NULL,
 acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(procedure_id, revision, user_id),
 FOREIGN KEY(procedure_id, revision) REFERENCES procedure_versions(procedure_id, revision)
);
