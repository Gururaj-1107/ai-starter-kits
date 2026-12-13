CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('manager','resident')));
CREATE TABLE residents(id serial PRIMARY KEY,account text UNIQUE NOT NULL,title text UNIQUE NOT NULL);
CREATE TABLE dues(id serial PRIMARY KEY,unit int REFERENCES residents,cents int CHECK(cents>0),period date,paid boolean DEFAULT false,UNIQUE(unit,period));
CREATE TABLE visitors(id serial PRIMARY KEY,unit int REFERENCES residents,title text,arrived timestamptz DEFAULT now());
CREATE TABLE complaints(id serial PRIMARY KEY,unit int REFERENCES residents,title text,status text DEFAULT 'open');
CREATE TABLE bookings(id serial PRIMARY KEY,unit int REFERENCES residents,facility text,slot timestamp,UNIQUE(facility,slot));
