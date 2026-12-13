INSERT INTO vehicles(title,driver,service_at) VALUES ('Sample truck','sample-driver',5000) ON CONFLICT DO NOTHING;
