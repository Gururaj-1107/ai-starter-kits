INSERT INTO translations(id, author_id, title, source, locale, draft, status)
VALUES
  ('6a38b55a-e886-4962-923e-073ab08b94c1', 'demo', 'Library pickup reminder', 'Your reserved books are ready at the front desk.', 'fr', 'Vos livres réservés sont disponibles à l’accueil.', 'pending'),
  ('f4ddc6a5-3e8c-493f-9d07-9fc238dc8187', 'demo', 'Museum hours notice', 'The museum opens at noon on Mondays.', 'es', 'El museo abre al mediodía los lunes.', 'approved')
ON CONFLICT (id) DO NOTHING;

INSERT INTO translation_reviews(translation_id, revision, reviewer_id, outcome, note)
VALUES ('f4ddc6a5-3e8c-493f-9d07-9fc238dc8187', 1, 'demo-reviewer', 'approved', 'The opening time and day match the source.')
ON CONFLICT (translation_id, revision) DO NOTHING;
