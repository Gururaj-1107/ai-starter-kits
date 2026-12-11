INSERT INTO appointment_slots(id, service, starts_at)
VALUES ('802d55f0-d125-4c14-bfc7-0e88c9cc38df', 'Sample consultation',
  date_trunc('day', now(), 'UTC') + interval '178 hours')
ON CONFLICT DO NOTHING;
