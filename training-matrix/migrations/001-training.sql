CREATE TABLE staff_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('volunteer','coordinator')));
CREATE TABLE training_courses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, instructions text NOT NULL
);
CREATE TABLE training_assignments (
 course_id uuid NOT NULL REFERENCES training_courses(id), volunteer_id text NOT NULL,
 completed_at timestamptz, PRIMARY KEY(course_id,volunteer_id)
);
CREATE INDEX volunteer_assignments ON training_assignments(volunteer_id,course_id);
