ALTER TABLE repo_entries ADD COLUMN proposal TEXT;

DROP TRIGGER repo_changed;
CREATE TRIGGER repo_changed AFTER UPDATE OF revision ON repo_entries BEGIN
 INSERT INTO repo_events VALUES(
   NEW.id,NEW.revision,COALESCE(NEW.reviewer,NEW.owner),
   COALESCE(json_extract(NEW.proposal,'$.status'),NEW.status),
   NEW.note,COALESCE(json_extract(NEW.proposal,'$.sha'),NEW.sha),NEW.updated
 );
END;
