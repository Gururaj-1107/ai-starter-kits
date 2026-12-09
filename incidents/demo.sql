WITH example AS (
  INSERT INTO incidents(id, title, severity, status, owner_id, created_at, acknowledged_at, resolved_at)
  VALUES ('5044e796-004a-45b6-b7c3-ab4d5704f92f', 'Demo checkout latency', 2, 'resolved', 'demo',
    '2026-01-01T12:00:00Z', '2026-01-01T12:04:00Z', '2026-01-01T12:18:00Z')
  ON CONFLICT (id) DO NOTHING RETURNING id
)
INSERT INTO incident_events(incident_id, kind, actor_id, note, created_at)
SELECT id, kind, 'demo', note, stamp FROM example CROSS JOIN (VALUES
  ('opened', 'Checkout latency exceeded the demo threshold.', '2026-01-01T12:00:00Z'::timestamptz),
  ('mitigating', 'The responder redirected traffic.', '2026-01-01T12:04:00Z'::timestamptz),
  ('resolved', 'Checkout latency returned to baseline.', '2026-01-01T12:18:00Z'::timestamptz)
) AS events(kind, note, stamp);
