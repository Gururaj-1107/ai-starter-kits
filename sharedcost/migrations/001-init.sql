CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('organizer','member')));
CREATE TABLE bills(id serial PRIMARY KEY,owner text NOT NULL,title text NOT NULL,cents int NOT NULL CHECK(cents>0),period date NOT NULL,UNIQUE(owner,title,period));
CREATE TABLE shares(id serial PRIMARY KEY,bill int REFERENCES bills NOT NULL,account text NOT NULL,cents int NOT NULL CHECK(cents>0),status text DEFAULT 'due' NOT NULL CHECK(status IN ('due','reported','settled')),UNIQUE(bill,account));
