CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('merchant', 'shopper'))
);

CREATE TABLE retail_products (
  sku text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 1 AND 1000000),
  stock integer NOT NULL DEFAULT 0 CHECK (stock BETWEEN 0 AND 10000000),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved BETWEEN 0 AND stock)
);

CREATE TABLE retail_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopper_id text NOT NULL,
  checkout_key uuid NOT NULL,
  fingerprint text NOT NULL,
  delivery text NOT NULL,
  status text NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'packed', 'shipped', 'cancelled')),
  tracking text,
  total_cents bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shopper_id, checkout_key),
  CHECK ((status = 'shipped') = (tracking IS NOT NULL))
);
CREATE INDEX retail_orders_shopper ON retail_orders(shopper_id, created_at DESC, id);

CREATE TABLE retail_order_items (
  order_id uuid NOT NULL REFERENCES retail_orders(id),
  sku text NOT NULL REFERENCES retail_products(sku),
  name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  PRIMARY KEY (order_id, sku)
);

CREATE TABLE retail_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES retail_orders(id),
  status text NOT NULL CHECK (status IN ('placed','packed','shipped','cancelled')),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, status)
);
