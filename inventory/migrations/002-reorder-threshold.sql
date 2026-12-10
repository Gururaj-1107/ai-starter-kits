ALTER TABLE products ADD COLUMN reorder_at integer CHECK (reorder_at BETWEEN 0 AND 1000000);
