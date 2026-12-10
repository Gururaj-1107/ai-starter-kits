CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('student', 'reviewer'))
);
CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  instructions text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES assignments(id),
  student_id text NOT NULL,
  response text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewer_id text,
  feedback text,
  reviewed_at timestamptz,
  UNIQUE (assignment_id, student_id),
  CHECK ((reviewer_id IS NULL AND feedback IS NULL AND reviewed_at IS NULL)
    OR (reviewer_id IS NOT NULL AND feedback IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE INDEX submissions_student_date ON submissions(student_id, submitted_at DESC);
