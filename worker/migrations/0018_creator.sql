ALTER TABLE studio_activity ADD COLUMN collection TEXT NOT NULL DEFAULT '';
CREATE INDEX studio_shelves ON studio_activity(actor,kind,collection);
CREATE INDEX studio_decisions ON studio_history(post,decision,version);
