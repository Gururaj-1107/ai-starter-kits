CREATE TABLE staff_roles (
  user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('teacher','learner'))
);
CREATE TABLE quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id text NOT NULL,
  title text NOT NULL,
  questions jsonb NOT NULL,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE quiz_attempts (
  quiz_id uuid NOT NULL REFERENCES quizzes(id),
  learner_id text NOT NULL,
  score integer NOT NULL,
  total integer NOT NULL,
  PRIMARY KEY(quiz_id,learner_id),
  CHECK(score BETWEEN 0 AND total)
);
