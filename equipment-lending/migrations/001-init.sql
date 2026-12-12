CREATE TABLE staff_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('borrower', 'custodian')));
CREATE TABLE equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text UNIQUE NOT NULL
);
CREATE TABLE loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item uuid NOT NULL REFERENCES equipment,
  borrower text NOT NULL,
  due timestamptz NOT NULL,
  checked_out timestamptz,
  returned timestamptz
);
CREATE UNIQUE INDEX active_loan ON loans(item) WHERE returned IS NULL;
