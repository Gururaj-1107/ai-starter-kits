INSERT INTO retail_products (sku,name,category,description,price_cents,stock) VALUES
  ('CAN-TOTE','Canvas Market Tote','Accessories','Heavyweight canvas with a reinforced base and internal pocket.',2850,24),
  ('DESK-TRAY','Maple Desk Tray','Workspace','A small organizer for keys, pens, and chargers.',3200,12),
  ('DOT-NOTE','Dot Grid Notebook','Stationery','Lay-flat binding with 160 pages of recycled paper.',1490,56),
  ('WRK-SHIRT','Workshop Overshirt','Apparel','Rust cotton canvas with a relaxed cut and two patch pockets.',6800,16),
  ('RIB-CREW','Ribbed Crew','Apparel','A soft ivory rib knit with a straight hem and an easy fit.',4200,18),
  ('STD-TRSR','Studio Trousers','Apparel','Charcoal cotton twill with a straight leg and front pleats.',7400,11),
  ('SBL-PACK','Sable Daypack','Accessories','Charcoal canvas, matte zippers, and a padded interior sleeve.',6400,9),
  ('HBR-CAP','Harbor Cap','Accessories','Navy cotton twill with a curved brim and an adjustable strap.',2400,27)
ON CONFLICT (sku) DO NOTHING;

INSERT INTO retail_orders (id,shopper_id,checkout_key,fingerprint,delivery,status,tracking,total_cents) VALUES
  ('6c784d6b-8f8f-413a-be20-3e74ff7a8b51','demo-shopper','6c784d6b-8f8f-413a-be20-3e74ff7a8b52','demo','Juniper Studio, 14 Sample Lane, Newtown','shipped','DEMO-CARRIER-021',2850)
ON CONFLICT (id) DO NOTHING;
INSERT INTO retail_order_items (order_id,sku,name,quantity,price_cents) VALUES
  ('6c784d6b-8f8f-413a-be20-3e74ff7a8b51','CAN-TOTE','Canvas Market Tote',1,2850)
ON CONFLICT DO NOTHING;
INSERT INTO retail_events (order_id,status,actor) VALUES
  ('6c784d6b-8f8f-413a-be20-3e74ff7a8b51','placed','demo-shopper'),
  ('6c784d6b-8f8f-413a-be20-3e74ff7a8b51','packed','demo-merchant'),
  ('6c784d6b-8f8f-413a-be20-3e74ff7a8b51','shipped','demo-merchant')
ON CONFLICT DO NOTHING;
