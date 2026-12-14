INSERT INTO proposals(owner,client,title,scope) VALUES ('freelancer','client','Launch page','Mobile layout') ON CONFLICT DO NOTHING;
