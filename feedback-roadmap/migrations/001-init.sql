CREATE TABLE staff_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('customer', 'maintainer')));
CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  stage text NOT NULL DEFAULT 'proposed'
);
CREATE UNIQUE INDEX unique_request ON requests(lower(title));
CREATE TABLE votes (
  request uuid REFERENCES requests,
  voter text,
  PRIMARY KEY(request,voter)
);
