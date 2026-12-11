CREATE TABLE employee_attendance (
  employee_id text NOT NULL REFERENCES employees(id),
  work_date date NOT NULL,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  checked_out_at timestamptz,
  PRIMARY KEY (employee_id, work_date),
  CHECK (work_date = (checked_in_at AT TIME ZONE 'UTC')::date),
  CHECK (checked_out_at >= checked_in_at)
);

CREATE UNIQUE INDEX employee_attendance_open ON employee_attendance(employee_id) WHERE checked_out_at IS NULL;
CREATE INDEX employee_attendance_history ON employee_attendance(work_date DESC, employee_id);
