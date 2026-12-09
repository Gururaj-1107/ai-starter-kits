BEGIN;
CREATE TABLE articles (id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL);
INSERT INTO articles (title, body) VALUES
  ('Reset your password', 'Choose Reset password from the sign-in page. Enter your campus email and follow the link sent to your inbox.'),
  ('Join campus Wi-Fi', 'Select Campus Wi-Fi, enter your campus credentials, and accept the network certificate when prompted.'),
  ('Borrow library equipment', 'Visit the library desk with your student ID to reserve a laptop or charger. Equipment can be borrowed for one day.');
PRAGMA user_version = 1;
COMMIT;
