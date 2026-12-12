INSERT INTO entries(owner,title,summary) VALUES('demo','Sample map','Accessible campus map') ON CONFLICT DO NOTHING;
