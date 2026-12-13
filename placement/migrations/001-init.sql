CREATE TABLE staff_roles(user_id text PRIMARY KEY, role text NOT NULL CHECK(role IN ('student','employer')));
CREATE TABLE students(owner text PRIMARY KEY,name text NOT NULL,gpa numeric NOT NULL CHECK(gpa BETWEEN 0 AND 10));
CREATE TABLE drives(id serial PRIMARY KEY,employer text NOT NULL,title text NOT NULL,minimum numeric NOT NULL CHECK(minimum BETWEEN 0 AND 10));
CREATE TABLE applications(id serial PRIMARY KEY,drive int REFERENCES drives,student text REFERENCES students,status text DEFAULT 'applied',UNIQUE(drive,student));
