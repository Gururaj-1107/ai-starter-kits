CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('dispatcher','driver')));
CREATE TABLE vehicles(id serial PRIMARY KEY,title text UNIQUE,driver text,odometer int DEFAULT 0,service_at int);
CREATE TABLE trips(id serial PRIMARY KEY,vehicle int REFERENCES vehicles,driver text,km int CHECK(km>0),fuel numeric(10,2) CHECK(fuel>=0),logged timestamptz DEFAULT now());
