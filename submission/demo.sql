INSERT INTO challenges VALUES(-1,'demo','Sample hackathon',now()+interval '7 days') ON CONFLICT DO NOTHING;
