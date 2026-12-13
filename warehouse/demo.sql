INSERT INTO stock(sku,location,units) VALUES('Sample bolt','Demo',50) ON CONFLICT DO NOTHING;
