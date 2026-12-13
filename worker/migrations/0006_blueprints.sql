-- Keep v1 blueprints in the existing owner-scoped, versioned draft.
CREATE TRIGGER IF NOT EXISTS blueprint_insert BEFORE INSERT ON projects
WHEN json_type(NEW.draft,'$.blueprint') IS NOT NULL AND (
  json_extract(NEW.draft,'$.blueprint.schemaVersion') IS NOT 1 OR
  json_extract(NEW.draft,'$.blueprint.configuration') IS NOT json_extract(NEW.draft,'$.configuration'))
BEGIN SELECT RAISE(ABORT,'Invalid blueprint'); END;
CREATE TRIGGER IF NOT EXISTS blueprint_update BEFORE UPDATE OF draft ON projects
WHEN json_type(NEW.draft,'$.blueprint') IS NOT NULL AND (
  json_extract(NEW.draft,'$.blueprint.schemaVersion') IS NOT 1 OR
  json_extract(NEW.draft,'$.blueprint.configuration') IS NOT json_extract(NEW.draft,'$.configuration'))
BEGIN SELECT RAISE(ABORT,'Invalid blueprint'); END;
