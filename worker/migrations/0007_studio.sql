DROP TRIGGER IF EXISTS blueprint_insert;
DROP TRIGGER IF EXISTS blueprint_update;
CREATE TRIGGER IF NOT EXISTS blueprint_insert BEFORE INSERT ON projects
WHEN json_type(NEW.draft,'$.blueprint') IS NOT NULL AND (
  coalesce(json_extract(NEW.draft,'$.blueprint.schemaVersion'),0) NOT IN (1,2) OR
  json_extract(NEW.draft,'$.blueprint.configuration') IS NOT json_extract(NEW.draft,'$.configuration'))
BEGIN SELECT RAISE(ABORT,'Invalid blueprint'); END;
CREATE TRIGGER IF NOT EXISTS blueprint_update BEFORE UPDATE OF draft ON projects
WHEN json_type(NEW.draft,'$.blueprint') IS NOT NULL AND (
  coalesce(json_extract(NEW.draft,'$.blueprint.schemaVersion'),0) NOT IN (1,2) OR
  json_extract(NEW.draft,'$.blueprint.configuration') IS NOT json_extract(NEW.draft,'$.configuration'))
BEGIN SELECT RAISE(ABORT,'Invalid blueprint'); END;
