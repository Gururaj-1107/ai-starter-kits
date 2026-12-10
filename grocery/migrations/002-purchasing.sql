CREATE TABLE grocery_suppliers (
  code text PRIMARY KEY,
  name text NOT NULL,
  contact_email text
);

CREATE TABLE grocery_purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code text NOT NULL REFERENCES grocery_suppliers(code),
  status text NOT NULL DEFAULT 'placed' CHECK (status IN ('placed','partial','received','cancelled')),
  expected_on date NOT NULL,
  placed_by text NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT now(),
  order_key uuid,
  fingerprint text,
  cancelled_by text,
  cancelled_at timestamptz,
  UNIQUE (placed_by,order_key),
  CHECK ((order_key IS NULL) = (fingerprint IS NULL)),
  CHECK ((status = 'cancelled' AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL)
    OR (status <> 'cancelled' AND cancelled_by IS NULL AND cancelled_at IS NULL))
);
CREATE INDEX grocery_purchase_due ON grocery_purchase_orders(expected_on,id) WHERE status IN ('placed','partial');

CREATE TABLE grocery_purchase_lines (
  order_id uuid NOT NULL REFERENCES grocery_purchase_orders(id),
  sku text NOT NULL REFERENCES grocery_products(sku),
  ordered_units integer NOT NULL CHECK (ordered_units BETWEEN 1 AND 100000),
  received_units integer NOT NULL DEFAULT 0 CHECK (received_units BETWEEN 0 AND ordered_units),
  unit_cost_cents integer NOT NULL CHECK (unit_cost_cents BETWEEN 1 AND 1000000),
  PRIMARY KEY (order_id,sku)
);
CREATE INDEX grocery_purchase_by_sku ON grocery_purchase_lines(sku);

CREATE TABLE grocery_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES grocery_purchase_orders(id),
  delivery_key uuid NOT NULL,
  reference text NOT NULL,
  fingerprint text NOT NULL,
  received_by text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id,delivery_key),
  UNIQUE (order_id,reference)
);

ALTER TABLE grocery_movements ADD COLUMN delivery_id uuid REFERENCES grocery_deliveries(id);
ALTER TABLE grocery_movements ADD CONSTRAINT grocery_delivery_is_receipt CHECK (delivery_id IS NULL OR kind = 'receive');
CREATE INDEX grocery_movements_delivery ON grocery_movements(delivery_id,id) WHERE delivery_id IS NOT NULL;
