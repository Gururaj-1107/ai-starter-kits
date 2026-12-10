CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('borrower', 'custodian'))
);
CREATE TABLE equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tag text NOT NULL UNIQUE,
  name text NOT NULL
);
CREATE TABLE loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES equipment(id),
  borrower_id text NOT NULL,
  checked_out_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  returned_at timestamptz,
  CHECK (due_at > checked_out_at)
);
CREATE UNIQUE INDEX one_active_loan ON loans(equipment_id) WHERE returned_at IS NULL;
CREATE INDEX loans_borrower ON loans(borrower_id, checked_out_at DESC);
