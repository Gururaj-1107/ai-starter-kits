CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('donor','coordinator')));
CREATE TABLE pledges(id serial PRIMARY KEY,donor text NOT NULL,title text NOT NULL,quantity int NOT NULL CHECK(quantity>0),coordinator text,slot timestamp,collected int NOT NULL DEFAULT 0 CHECK(collected BETWEEN 0 AND quantity),UNIQUE(coordinator,slot));
