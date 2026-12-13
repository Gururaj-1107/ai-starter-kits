CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('manager','operator')));
CREATE TABLE stock(id serial PRIMARY KEY,sku text,location text,units int NOT NULL CHECK(units>=0),UNIQUE(sku,location));
CREATE TABLE movements(id serial PRIMARY KEY,actor text,bin int REFERENCES stock,delta int,reason text,created timestamptz DEFAULT now());
CREATE FUNCTION transfer_stock(actor_id text,source_id int,destination text,amount int) RETURNS int LANGUAGE plpgsql AS $$
DECLARE item text;target_id int;
BEGIN
  PERFORM pg_advisory_xact_lock(93420);
  UPDATE stock SET units=units-amount WHERE id=source_id AND location<>destination AND units>=amount AND amount>0 RETURNING sku INTO item;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO stock(sku,location,units) VALUES(item,destination,amount)
    ON CONFLICT(sku,location) DO UPDATE SET units=stock.units+amount RETURNING id INTO target_id;
  INSERT INTO movements(actor,bin,delta,reason) VALUES(actor_id,source_id,-amount,'transfer'),(actor_id,target_id,amount,'transfer');
  RETURN target_id;
END $$;
