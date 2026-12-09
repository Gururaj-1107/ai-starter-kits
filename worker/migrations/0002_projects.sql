CREATE TABLE projects (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  title TEXT NOT NULL, draft TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE INDEX projects_owner_updated ON projects(owner_id, updated_at DESC, id);
CREATE TABLE project_versions (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version INTEGER NOT NULL, title TEXT NOT NULL, draft TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, version)
);
CREATE TRIGGER project_first_version AFTER INSERT ON projects BEGIN
  INSERT INTO project_versions VALUES (NEW.id, NEW.version, NEW.title, NEW.draft, NEW.updated_at);
END;
CREATE TRIGGER project_next_version AFTER UPDATE OF version ON projects BEGIN
  INSERT INTO project_versions VALUES (NEW.id, NEW.version, NEW.title, NEW.draft, NEW.updated_at);
  DELETE FROM project_versions WHERE project_id = NEW.id AND version <= NEW.version - 10;
END;
CREATE TABLE project_write_limits (
  owner_id TEXT PRIMARY KEY NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  minute INTEGER NOT NULL, requests INTEGER NOT NULL
);
