BEGIN;
CREATE TABLE subscriptions(id INTEGER PRIMARY KEY,name TEXT,category TEXT,cents INTEGER,cycle TEXT,renewal TEXT,cancelled INTEGER DEFAULT 0);
PRAGMA user_version=1;
COMMIT;
