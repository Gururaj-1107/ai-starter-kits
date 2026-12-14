CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('finder','claimant')));
CREATE TABLE items(id serial PRIMARY KEY,owner text NOT NULL,title text NOT NULL,place text NOT NULL,returned integer,UNIQUE(owner,title,place));
CREATE TABLE claims(id serial PRIMARY KEY,item int REFERENCES items NOT NULL,claimant text NOT NULL,proof text NOT NULL,UNIQUE(item,claimant));
ALTER TABLE items ADD FOREIGN KEY(returned) REFERENCES claims;
