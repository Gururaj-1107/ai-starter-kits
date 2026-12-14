CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('tutor','student')));
CREATE TABLE circles(id serial PRIMARY KEY,owner text NOT NULL,title text NOT NULL,UNIQUE(owner,title));
CREATE TABLE participants(circle int REFERENCES circles,student text,PRIMARY KEY(circle,student));
CREATE TABLE meetings(id serial PRIMARY KEY,circle int REFERENCES circles,title text NOT NULL,slot timestamp NOT NULL,UNIQUE(circle,slot));
CREATE TABLE resources(id serial PRIMARY KEY,circle int REFERENCES circles,title text NOT NULL,author text NOT NULL,reference text NOT NULL);
