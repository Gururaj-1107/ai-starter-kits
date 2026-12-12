CREATE TABLE staff_roles (
  user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('author','publisher'))
);
CREATE TABLE articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  body text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','review','approved','published')),
  public_title text,
  public_body text,
  public_revision integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
