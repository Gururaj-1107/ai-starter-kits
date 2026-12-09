WITH receipt AS (
  INSERT INTO movements(idempotency_key, sku, to_location, quantity, actor_id)
  VALUES ('94fb2f0f-14a5-4129-ba43-edcaef6c23f2', 'KIT-01', 'MAIN', 20, 'demo')
  ON CONFLICT (idempotency_key) DO NOTHING RETURNING sku, to_location, quantity
)
INSERT INTO stock SELECT sku, to_location, quantity FROM receipt
ON CONFLICT (sku, location) DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity;
