CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('captain','builder')));
CREATE TABLE openings(id serial PRIMARY KEY, owner text NOT NULL,title text NOT NULL,skill text NOT NULL,slot text NOT NULL,winner integer, UNIQUE(owner,title,skill,slot));
CREATE TABLE offers(id serial PRIMARY KEY,opening integer REFERENCES openings NOT NULL,applicant text NOT NULL,pitch text NOT NULL,invited boolean NOT NULL DEFAULT false,UNIQUE(opening,applicant));
ALTER TABLE openings ADD FOREIGN KEY(winner) REFERENCES offers;
