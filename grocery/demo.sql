INSERT INTO grocery_products (sku,name,barcode,price_cents,reorder_at) VALUES
  ('GRK-YOG','Greek Yogurt','012345670012',549,12),
  ('ORG-APL','Organic Apples','012345670029',189,20),
  ('OAT-MLK','Oat Milk','012345670036',429,15)
ON CONFLICT (sku) DO NOTHING;

INSERT INTO grocery_lots (id,sku,code,expires_on,remaining) VALUES
  ('d9659555-9293-4c02-a49a-4670eb75ec0a','GRK-YOG','YOG-B42',CURRENT_DATE + 3,8),
  ('d9659555-9293-4c02-a49a-4670eb75ec0b','GRK-YOG','YOG-B44',CURRENT_DATE + 11,22),
  ('d9659555-9293-4c02-a49a-4670eb75ec0c','ORG-APL','APL-C19',CURRENT_DATE - 1,6),
  ('d9659555-9293-4c02-a49a-4670eb75ec0d','ORG-APL','APL-C21',CURRENT_DATE + 5,18),
  ('d9659555-9293-4c02-a49a-4670eb75ec0e','OAT-MLK','OAT-D83',CURRENT_DATE + 60,26)
ON CONFLICT (id) DO NOTHING;

INSERT INTO grocery_movements (lot_id,kind,units,actor)
SELECT id,'receive',remaining,'demo' FROM grocery_lots l WHERE code IN ('YOG-B42','YOG-B44','APL-C19','APL-C21','OAT-D83')
  AND remaining > 0 AND NOT EXISTS (SELECT 1 FROM grocery_movements WHERE lot_id = l.id AND kind = 'receive');
