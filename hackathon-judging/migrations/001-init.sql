CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('team','organizer','judge')));
CREATE TABLE entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner text UNIQUE NOT NULL,title text NOT NULL,summary text NOT NULL,published boolean DEFAULT false);
CREATE TABLE scores(entry uuid REFERENCES entries,judge text,impact int CHECK(impact BETWEEN 0 AND 10),craft int CHECK(craft BETWEEN 0 AND 10),PRIMARY KEY(entry,judge));
