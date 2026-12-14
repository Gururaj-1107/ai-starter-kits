CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('freelancer','client')));
CREATE TABLE proposals(id serial PRIMARY KEY,owner text NOT NULL,client text NOT NULL,title text NOT NULL,scope text NOT NULL,revision int DEFAULT 1,status text DEFAULT 'sent',feedback text,delivery text,UNIQUE(owner,client,title));
CREATE TABLE history(id serial PRIMARY KEY,proposal int REFERENCES proposals,revision int,scope text,feedback text);
