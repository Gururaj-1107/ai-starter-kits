CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('dispatcher', 'operator'))
);

CREATE TABLE print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  client text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100000),
  due_on date NOT NULL,
  instructions text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'printing', 'ready', 'collected')),
  assigned_to text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'queued') = (assigned_to IS NULL))
);
CREATE INDEX print_jobs_due ON print_jobs(due_on, id);
