INSERT INTO resources(id,owner_id,title,summary,url,status)
VALUES ('00000000-0000-4000-8000-000000004301','sample','Sample library program','Fictional listing for a local reading group.','https://example.org/library','published')
ON CONFLICT DO NOTHING;
