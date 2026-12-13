CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('client','freelancer')));
CREATE TABLE projects(id serial PRIMARY KEY,title text NOT NULL,creator text NOT NULL,client text NOT NULL);
CREATE TABLE milestones(id serial PRIMARY KEY,project int REFERENCES projects,title text NOT NULL,cents integer CHECK(cents>0),deliverable text,status text DEFAULT 'planned',invoice_date date);
