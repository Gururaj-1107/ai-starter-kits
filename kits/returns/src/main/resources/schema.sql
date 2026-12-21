CREATE TABLE IF NOT EXISTS orders (
  code text PRIMARY KEY, remaining integer NOT NULL CHECK(remaining >= 0),
  cents integer NOT NULL, restocked integer NOT NULL DEFAULT 0
);
INSERT INTO orders(code,remaining,cents) VALUES ('BLUE',10,1250),('TEST',40,600)
ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS tickets (
  id uuid PRIMARY KEY, code text REFERENCES orders, qty integer CHECK(qty>0),
  status text NOT NULL DEFAULT 'pending', refund integer NOT NULL DEFAULT 0,
  created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS events (
  ticket uuid REFERENCES tickets, action text, happened timestamptz DEFAULT now(),
  PRIMARY KEY(ticket,action)
);
