INSERT INTO procedures(id) VALUES ('00000000-0000-4000-8000-000000004102') ON CONFLICT DO NOTHING;
INSERT INTO procedure_versions(procedure_id,revision,title,body)
VALUES ('00000000-0000-4000-8000-000000004102',1,'Sample workspace opening','Confirm the shared equipment is ready and record any issues.') ON CONFLICT DO NOTHING;
