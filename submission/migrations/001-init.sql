CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('organizer','participant')));
CREATE TABLE challenges(id serial PRIMARY KEY,owner text,title text,deadline timestamptz);
CREATE TABLE teams(id serial PRIMARY KEY,owner text,challenge int REFERENCES challenges,name text,status text DEFAULT 'registered',UNIQUE(owner,challenge),UNIQUE(challenge,name));
CREATE TABLE revisions(id serial PRIMARY KEY,team int REFERENCES teams,title text,summary text,submitted timestamptz DEFAULT now());
