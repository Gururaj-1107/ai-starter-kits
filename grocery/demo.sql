INSERT INTO grocery_products (sku,name,barcode,price_cents,reorder_at,department) VALUES
  ('GRK-YOG','Greek Yogurt','012345670012',549,12,'Dairy'),
  ('ORG-APL','Organic Apples','012345670029',189,20,'Produce'),
  ('OAT-MLK','Oat Milk','012345670036',429,15,'Drinks'),
  ('BAK-SRD','Country Sourdough',NULL,460,6,'Bakery'),
  ('VIN-TOM','Vine Tomatoes',NULL,349,5,'Produce'),
  ('BLD-ORA','Blood Oranges',NULL,425,5,'Produce'),
  ('FRM-EGG','Farm Eggs',NULL,475,5,'Dairy'),
  ('WLD-HNY','Wildflower Honey',NULL,850,4,'Pantry')
ON CONFLICT (sku) DO NOTHING;

INSERT INTO grocery_lots (id,sku,code,expires_on,remaining) VALUES
  ('d9659555-9293-4c02-a49a-4670eb75ec0a','GRK-YOG','YOG-B42',CURRENT_DATE + 3,8),
  ('d9659555-9293-4c02-a49a-4670eb75ec0b','GRK-YOG','YOG-B44',CURRENT_DATE + 11,22),
  ('d9659555-9293-4c02-a49a-4670eb75ec0c','ORG-APL','APL-C19',CURRENT_DATE - 1,6),
  ('d9659555-9293-4c02-a49a-4670eb75ec0d','ORG-APL','APL-C21',CURRENT_DATE + 5,18),
  ('d9659555-9293-4c02-a49a-4670eb75ec0e','OAT-MLK','OAT-D83',CURRENT_DATE + 60,26),
  ('d9659555-9293-4c02-a49a-4670eb75ec0f','BAK-SRD','SRD-DEMO',CURRENT_DATE + 2,8),
  ('d9659555-9293-4c02-a49a-4670eb75ec10','VIN-TOM','TOM-DEMO',CURRENT_DATE + 5,14),
  ('d9659555-9293-4c02-a49a-4670eb75ec11','BLD-ORA','ORA-DEMO',CURRENT_DATE + 14,22),
  ('d9659555-9293-4c02-a49a-4670eb75ec12','FRM-EGG','EGG-DEMO',CURRENT_DATE + 11,12),
  ('d9659555-9293-4c02-a49a-4670eb75ec13','WLD-HNY','HNY-DEMO',NULL,16)
ON CONFLICT (id) DO NOTHING;

INSERT INTO grocery_movements (lot_id,kind,units,actor)
SELECT id,'receive',remaining,'demo' FROM grocery_lots l WHERE code IN ('YOG-B42','YOG-B44','APL-C19','APL-C21','OAT-D83','SRD-DEMO','TOM-DEMO','ORA-DEMO','EGG-DEMO','HNY-DEMO')
  AND remaining > 0 AND NOT EXISTS (SELECT 1 FROM grocery_movements WHERE lot_id = l.id AND kind = 'receive');

INSERT INTO grocery_suppliers (code,name,contact_email) VALUES
  ('DEMO-FARMS','North Market Produce','orders@north-market.example'),
  ('DEMO-DAIRY','Valley Dairy Co.','dispatch@valley-dairy.example')
ON CONFLICT (code) DO NOTHING;

INSERT INTO grocery_purchase_orders (id,supplier_code,expected_on,placed_by)
SELECT id,supplier_code,CURRENT_DATE + lead_days,'demo' FROM (VALUES
  ('9e945815-aded-49e9-967a-307818ba9861'::uuid,'DEMO-FARMS',1),
  ('9e945815-aded-49e9-967a-307818ba9862'::uuid,'DEMO-DAIRY',-1)
) seeded(id,supplier_code,lead_days)
ON CONFLICT (id) DO NOTHING;

INSERT INTO grocery_purchase_lines (order_id,sku,ordered_units,unit_cost_cents) VALUES
  ('9e945815-aded-49e9-967a-307818ba9861','ORG-APL',24,95),
  ('9e945815-aded-49e9-967a-307818ba9862','GRK-YOG',16,310),
  ('9e945815-aded-49e9-967a-307818ba9862','OAT-MLK',12,235)
ON CONFLICT (order_id,sku) DO NOTHING;
