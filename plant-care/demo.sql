INSERT INTO plant_schedules (id, plant, location, instructions, starts_on, interval_days)
VALUES
  ('122ce17f-f827-4932-bd88-96b88ae87241', 'Lemon basil', 'Propagation bench', 'Check the soil and water only if the surface is dry.', '2026-01-12', 1),
  ('708c04ef-fdee-4d24-aaf8-462b3965f766', 'Boston fern', 'Shade house', 'Mist the fronds and check the drainage tray.', '2026-01-12', 1),
  ('7f63f80c-e23c-4ce5-912f-502da935efe9', 'Spider plant', 'Shade house', 'Check for dry tips and rotate the pot a quarter turn.', '2026-01-12', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO care_completions (schedule_id, due_on, completed_at, completed_by, note)
SELECT id, starts_on, starts_on::timestamp AT TIME ZONE 'UTC', 'demo', 'Misted the fronds and emptied the drainage tray.'
FROM plant_schedules WHERE id = '708c04ef-fdee-4d24-aaf8-462b3965f766'
ON CONFLICT (schedule_id, due_on) DO NOTHING;
