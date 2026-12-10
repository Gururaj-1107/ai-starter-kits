CREATE TABLE staff_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('operator', 'manager')));
CREATE TABLE products (sku text PRIMARY KEY, name text NOT NULL);
CREATE TABLE locations (code text PRIMARY KEY, name text NOT NULL);
CREATE TABLE stock (
  sku text REFERENCES products(sku), location text REFERENCES locations(code),
  quantity integer NOT NULL CHECK (quantity >= 0), PRIMARY KEY (sku, location)
);
CREATE TABLE movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, idempotency_key uuid NOT NULL UNIQUE,
  sku text NOT NULL REFERENCES products(sku), from_location text REFERENCES locations(code),
  to_location text REFERENCES locations(code), quantity integer NOT NULL CHECK (quantity > 0),
  actor_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_location IS NOT NULL OR to_location IS NOT NULL), CHECK (from_location IS DISTINCT FROM to_location)
);
INSERT INTO products VALUES ('KIT-01', 'Demo equipment kit');
INSERT INTO locations VALUES ('MAIN', 'Main storeroom'), ('FIELD', 'Field office');
