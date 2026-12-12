CREATE TABLE staff_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('contributor','moderator')));
CREATE TABLE resources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL, title text NOT NULL, summary text NOT NULL,
 url text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX resource_publication ON resources(status,created_at,id);
