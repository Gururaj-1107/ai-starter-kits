INSERT INTO purchase_requests (id, owner_id, title, description, currency)
VALUES ('456a82da-e5d9-4bc4-9d77-bcf84eb8ca45', 'demo', 'Workshop safety kits',
  'Purchase 20 eye protection and glove kits for the community workshop.', 'USD')
ON CONFLICT (id) DO NOTHING;

INSERT INTO supplier_quotes (id, request_id, supplier, amount_cents, lead_days, notes)
VALUES
  ('38bdec56-b23f-4e33-8e56-c4d9e8c77961', '456a82da-e5d9-4bc4-9d77-bcf84eb8ca45', 'East Ridge Safety', 54000, 12, 'Standard shipping included.'),
  ('09f8fe9e-2f22-4d6d-9350-e10ab8c7a926', '456a82da-e5d9-4bc4-9d77-bcf84eb8ca45', 'Birch Supply Co.', 58000, 4, 'Local stock and delivery before training.'),
  ('baabf9a6-c5a6-47f2-9a11-a4fb9fcb3bff', '456a82da-e5d9-4bc4-9d77-bcf84eb8ca45', 'Northline Industrial', 62000, 7, 'Includes spare gloves.')
ON CONFLICT (id) DO NOTHING;

UPDATE purchase_requests SET selected_quote_id = '09f8fe9e-2f22-4d6d-9350-e10ab8c7a926',
  rationale = 'Birch can deliver before training with a lower price than the other supplier that can meet the date.',
  selected_at = '2026-01-12T10:00:00Z'
WHERE id = '456a82da-e5d9-4bc4-9d77-bcf84eb8ca45' AND selected_quote_id IS NULL;
