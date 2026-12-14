CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('mentor','team')));
CREATE TABLE sessions(id serial PRIMARY KEY,owner text NOT NULL,title text NOT NULL,slot timestamp NOT NULL CHECK(date_trunc('hour',slot)=slot),team text,advice text,UNIQUE(owner,slot),UNIQUE(team,slot));
