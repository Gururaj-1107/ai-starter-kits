CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('volunteer', 'coordinator'))
);
CREATE TABLE shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  location text NOT NULL,
  starts_at timestamptz NOT NULL,
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 1000)
);
CREATE TABLE signups (
  shift_id uuid NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  volunteer_id text NOT NULL,
  PRIMARY KEY (shift_id, volunteer_id)
);
