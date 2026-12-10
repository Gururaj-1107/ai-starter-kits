CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('contributor', 'reviewer'))
);

CREATE TABLE translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL,
  title text NOT NULL,
  source text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('de', 'es', 'fr', 'ja')),
  draft text NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'changes_requested')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX translations_author_queue ON translations(author_id, updated_at DESC, id);

CREATE TABLE translation_reviews (
  translation_id uuid NOT NULL REFERENCES translations(id),
  revision integer NOT NULL CHECK (revision > 0),
  reviewer_id text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('approved', 'changes_requested')),
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (translation_id, revision)
);
