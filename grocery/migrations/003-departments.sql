ALTER TABLE grocery_products ADD COLUMN department text NOT NULL DEFAULT 'General'
  CHECK (char_length(btrim(department)) BETWEEN 1 AND 40);
