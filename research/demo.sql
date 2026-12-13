INSERT INTO projects(title,lead,contributor) VALUES ('Sample study','sample-lead','sample-contributor') ON CONFLICT DO NOTHING;
