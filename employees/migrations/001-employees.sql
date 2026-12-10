CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('hr', 'manager', 'employee'))
);

CREATE TABLE employees (
  id text PRIMARY KEY,
  name text NOT NULL,
  department text NOT NULL,
  title text NOT NULL,
  manager_id text REFERENCES employees(id) CHECK (manager_id <> id),
  starts_on date NOT NULL,
  balance integer NOT NULL CHECK (balance >= 0)
);
CREATE INDEX employees_reports ON employees(manager_id);

CREATE TABLE employee_leave (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id text NOT NULL REFERENCES employees(id),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on >= starts_on),
  units integer NOT NULL CHECK (units > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','withdrawn')),
  decided_by text,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status IN ('approved','declined')) = (decided_by IS NOT NULL)),
  CHECK ((decided_by IS NULL AND decision_note IS NULL AND decided_at IS NULL)
    OR (decided_by IS NOT NULL AND decision_note IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX employee_leave_dates ON employee_leave(employee_id, starts_on, ends_on);

CREATE TABLE employee_leave_journal (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id text NOT NULL REFERENCES employees(id),
  request_id uuid UNIQUE REFERENCES employee_leave(id),
  units integer NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((request_id IS NULL AND units >= 0) OR (request_id IS NOT NULL AND units < 0))
);
