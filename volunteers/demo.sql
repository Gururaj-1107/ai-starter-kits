INSERT INTO shifts (id, title, location, starts_at, capacity)
VALUES ('58448c10-9333-4883-b13d-2003a37f1155', 'Community garden morning crew', 'North garden', now() + interval '7 days', 4)
ON CONFLICT (id) DO NOTHING;
