INSERT INTO employees (id,name,department,title,manager_id,starts_on,balance) VALUES
  ('demo-ava','Ava Kapoor','Operations','Operations Lead',NULL,'2025-02-03',20),
  ('demo-maya','Maya Chen','Operations','Logistics Analyst','demo-ava','2026-03-09',15),
  ('demo-noah','Noah Martin','Product','Product Designer',NULL,'2025-07-21',18)
ON CONFLICT (id) DO NOTHING;

INSERT INTO employee_leave (id,employee_id,starts_on,ends_on,units) VALUES
  ('f54439ea-3c4a-44c7-9a26-bebbb3332131','demo-maya','2027-04-05','2027-04-07',3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO employee_leave_journal (employee_id,units,actor)
SELECT id,balance,'demo-hr' FROM employees e WHERE id IN ('demo-ava','demo-maya','demo-noah')
  AND NOT EXISTS (SELECT 1 FROM employee_leave_journal WHERE employee_id = e.id AND request_id IS NULL);

WITH demo_days AS (
  SELECT (now() AT TIME ZONE 'UTC')::date - offset_days AS work_date FROM generate_series(1, 6) AS offset_days
)
INSERT INTO employee_attendance (employee_id,work_date,checked_in_at,checked_out_at)
SELECT e.id,d.work_date,(d.work_date + time '09:00') AT TIME ZONE 'UTC',(d.work_date + time '17:00') AT TIME ZONE 'UTC'
FROM employees e CROSS JOIN demo_days d
WHERE e.id IN ('demo-ava','demo-maya','demo-noah') AND d.work_date >= e.starts_on
  AND extract(isodow FROM d.work_date) <= 5
  AND NOT EXISTS (SELECT 1 FROM employee_attendance a WHERE a.employee_id = e.id)
ON CONFLICT DO NOTHING;
