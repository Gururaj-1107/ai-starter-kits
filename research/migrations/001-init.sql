CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('lead','contributor')));
CREATE TABLE projects(id serial PRIMARY KEY,title text,lead text,contributor text,UNIQUE(lead,title));
CREATE TABLE experiments(id serial PRIMARY KEY,project int REFERENCES projects,title text,notes text,citation text,status text DEFAULT 'submitted',feedback text);
