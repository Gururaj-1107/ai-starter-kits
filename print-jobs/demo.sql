INSERT INTO print_jobs (id, title, client, quantity, due_on, instructions, status, assigned_to)
VALUES
  ('c8fa2738-8a28-4693-8229-4402980961b7', 'Spring gallery postcards', 'Juniper Arts Studio', 240, '2027-02-14', 'A6, full color, matte finish. Confirm the trim before printing.', 'queued', NULL),
  ('1cf9b550-b54e-4dac-a61e-8be74748d614', 'Workshops program booklets', 'Cedar Library', 85, '2027-02-11', 'Staple along the fold and bundle in sets of ten.', 'ready', 'demo')
ON CONFLICT (id) DO NOTHING;
