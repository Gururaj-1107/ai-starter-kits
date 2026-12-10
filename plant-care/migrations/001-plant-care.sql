CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('caretaker', 'coordinator'))
);

CREATE TABLE plant_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plant text NOT NULL,
  location text NOT NULL,
  instructions text NOT NULL,
  starts_on date NOT NULL,
  interval_days integer NOT NULL CHECK (interval_days BETWEEN 1 AND 365)
);

CREATE TABLE care_completions (
  schedule_id uuid NOT NULL REFERENCES plant_schedules (id),
  due_on date NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  completed_by text NOT NULL,
  note text NOT NULL,
  PRIMARY KEY (schedule_id, due_on)
);
