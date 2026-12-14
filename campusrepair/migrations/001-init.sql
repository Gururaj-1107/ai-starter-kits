CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('coordinator','technician')));
CREATE TABLE tickets(id serial PRIMARY KEY,owner text NOT NULL,title text NOT NULL,asset text NOT NULL,technician text,repair text,verified boolean DEFAULT false,reported timestamp DEFAULT now(),repaired timestamp);
CREATE UNIQUE INDEX active_fault ON tickets(asset) WHERE NOT verified;
