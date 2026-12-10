INSERT INTO events (id, title, starts_at, capacity)
VALUES ('b086b6c8-0a41-4dea-8087-06be7dad561f', 'Community design workshop', now() + interval '14 days', 2)
ON CONFLICT (id) DO NOTHING;
