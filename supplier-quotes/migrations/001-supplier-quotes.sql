CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('requester', 'reviewer'))
);

CREATE TABLE purchase_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('USD', 'EUR', 'GBP')),
  created_at timestamptz NOT NULL DEFAULT now(),
  selected_quote_id uuid,
  rationale text,
  selected_at timestamptz,
  CHECK ((selected_quote_id IS NULL AND rationale IS NULL AND selected_at IS NULL)
    OR (selected_quote_id IS NOT NULL AND rationale IS NOT NULL AND selected_at IS NOT NULL))
);

CREATE INDEX purchase_requests_owner_created ON purchase_requests (owner_id, created_at DESC, id DESC);

CREATE TABLE supplier_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES purchase_requests (id),
  supplier text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 1 AND 999999999),
  lead_days integer NOT NULL CHECK (lead_days BETWEEN 0 AND 3650),
  notes text NOT NULL,
  UNIQUE (request_id, id)
);

ALTER TABLE purchase_requests ADD CONSTRAINT selected_quote_matches_request
  FOREIGN KEY (id, selected_quote_id) REFERENCES supplier_quotes (request_id, id);
