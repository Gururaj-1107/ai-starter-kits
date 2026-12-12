INSERT INTO tickets(id,owner,subject,priority,due) VALUES('11111111-1111-4111-8111-111111111111','demo','Sample request','urgent',now()-interval '1 hour') ON CONFLICT DO NOTHING;
