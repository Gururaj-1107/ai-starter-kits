CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('manager', 'cashier'))
);

CREATE TABLE grocery_products (
  sku text PRIMARY KEY,
  name text NOT NULL,
  barcode text UNIQUE,
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 1 AND 1000000),
  reorder_at integer NOT NULL CHECK (reorder_at >= 0)
);

CREATE TABLE grocery_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL REFERENCES grocery_products(sku),
  code text NOT NULL,
  expires_on date,
  remaining integer NOT NULL CHECK (remaining >= 0),
  UNIQUE (sku, code)
);
CREATE INDEX grocery_lots_fefo ON grocery_lots(sku, expires_on, id) WHERE remaining > 0;

CREATE TABLE grocery_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  checkout_key uuid NOT NULL,
  fingerprint text NOT NULL,
  total_cents bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (actor, checkout_key)
);

CREATE TABLE grocery_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lot_id uuid NOT NULL REFERENCES grocery_lots(id),
  kind text NOT NULL CHECK (kind IN ('receive', 'sale', 'discard')),
  units integer NOT NULL CHECK (units > 0),
  actor text NOT NULL,
  receipt_id uuid REFERENCES grocery_receipts(id),
  price_cents integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'sale') = (receipt_id IS NOT NULL)),
  CHECK ((kind = 'sale') = (price_cents IS NOT NULL))
);
CREATE INDEX grocery_movements_receipt ON grocery_movements(receipt_id, id) WHERE receipt_id IS NOT NULL;
