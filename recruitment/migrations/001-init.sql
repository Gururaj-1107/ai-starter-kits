CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('recruiter','reviewer')));
CREATE TABLE jobs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL);
CREATE TABLE candidates(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job uuid NOT NULL REFERENCES jobs(id),candidate text NOT NULL,
  reviewer text,interview timestamptz,skill int CHECK(skill BETWEEN 1 AND 5),communication int CHECK(communication BETWEEN 1 AND 5),
  feedback text,stage text NOT NULL DEFAULT 'applied' CHECK(stage IN ('applied','scheduled','evaluated','hired','declined')));
CREATE UNIQUE INDEX reviewer_time ON candidates(reviewer,interview) WHERE stage='scheduled';
