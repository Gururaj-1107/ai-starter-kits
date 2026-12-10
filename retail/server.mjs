import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { cartFingerprint, cartLines, confirmRetry, price, shortText, skuCode } from '../ops/commerce.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const productSchema = z.strictObject({ sku: skuCode, name: shortText, category: shortText, description: z.string().trim().min(1).max(800), priceCents: price });
const orderSchema = z.strictObject({ key: z.uuid(), lines: cartLines, delivery: z.string().trim().min(1).max(500) });
const orderFields = 'id, delivery, status, tracking, total_cents AS "totalCents", created_at AS "createdAt"';

async function event(client, id, status, actor) {
  await client.query('INSERT INTO retail_events (order_id,status,actor) VALUES ($1,$2,$3)', [id, status, actor]);
}

await serve('retail', fileURLToPath(new URL('migrations/001-retail.sql', import.meta.url)), (app, pool) => {
  app.get('/api/store', async (_req, res) => {
    const user = res.locals.user;
    requireRole(user, 'merchant', 'shopper');
    const [{ rows: products }, { rows: orders }] = await Promise.all([
      pool.query('SELECT sku,name,category,description,price_cents AS "priceCents",stock - reserved AS stock, reserved FROM retail_products ORDER BY category,name,sku'),
      pool.query(`SELECT ${orderFields},
        (SELECT coalesce(jsonb_agg(item ORDER BY item.sku), '[]'::jsonb) FROM
          (SELECT sku,name,quantity,price_cents AS "priceCents" FROM retail_order_items WHERE order_id = retail_orders.id) item) AS items,
        (SELECT coalesce(jsonb_agg(change ORDER BY change.sequence), '[]'::jsonb) FROM
          (SELECT id AS sequence,status,created_at AS "createdAt" FROM retail_events WHERE order_id = retail_orders.id) change) AS events
        FROM retail_orders WHERE $1 = 'merchant' OR shopper_id = $2 ORDER BY created_at DESC,id LIMIT 100`, [user.role, user.id]),
    ]);
    res.json({ products, orders });
  });

  app.post('/api/products', async (req, res) => {
    requireRole(res.locals.user, 'merchant');
    const { sku, name, category, description, priceCents } = input(productSchema, req.body);
    await pool.query('INSERT INTO retail_products (sku,name,category,description,price_cents) VALUES ($1,$2,$3,$4,$5)', [sku,name,category,description,priceCents]);
    res.status(201).json({ sku });
  });

  app.post('/api/products/:sku/restock', async (req, res) => {
    requireRole(res.locals.user, 'merchant');
    const sku = input(skuCode, req.params.sku);
    const { quantity } = input(z.strictObject({ quantity: z.int().min(1).max(100000) }), req.body);
    const { rows: [product] } = await pool.query('UPDATE retail_products SET stock = stock + $2 WHERE sku = $1 AND stock + $2 <= 10000000 RETURNING stock - reserved AS stock', [sku,quantity]);
    if (!product) throw new Failure(409, 'Unable to restock this product. Check the SKU and stock limit.');
    res.json(product);
  });

  app.post('/api/orders', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'shopper');
    const { delivery, key, lines } = input(orderSchema, req.body);
    const fingerprint = cartFingerprint(lines, delivery);
    const result = await transaction(pool, async (client) => {
      const { rows: [order] } = await client.query(`INSERT INTO retail_orders (shopper_id,checkout_key,fingerprint,delivery)
        VALUES ($1,$2,$3,$4) ON CONFLICT(shopper_id,checkout_key) DO NOTHING RETURNING id`, [user.id,key,fingerprint,delivery]);
      if (!order) {
        const { rows: [existing] } = await client.query(`SELECT ${orderFields},fingerprint FROM retail_orders WHERE shopper_id = $1 AND checkout_key = $2`, [user.id,key]);
        const { fingerprint: stored, ...saved } = existing;
        confirmRetry(stored, fingerprint);
        return { saved, replay: true };
      }
      const { rows: products } = await client.query('SELECT sku,name,price_cents,stock - reserved AS stock FROM retail_products WHERE sku = ANY($1) ORDER BY sku FOR UPDATE', [lines.map(({ sku }) => sku)]);
      if (products.length !== lines.length) throw new Failure(404, 'A product in the cart is unavailable.');
      let total = 0;
      for (const product of products) {
        const { quantity } = lines.find(({ sku }) => sku === product.sku);
        if (quantity > product.stock) throw new Failure(409, `Insufficient stock for ${product.sku}.`);
        await client.query('UPDATE retail_products SET reserved = reserved + $2 WHERE sku = $1', [product.sku,quantity]);
        await client.query('INSERT INTO retail_order_items VALUES ($1,$2,$3,$4,$5)', [order.id,product.sku,product.name,quantity,product.price_cents]);
        total += quantity * product.price_cents;
      }
      await event(client, order.id, 'placed', user.id);
      const { rows: [saved] } = await client.query(`UPDATE retail_orders SET total_cents = $2 WHERE id = $1 RETURNING ${orderFields}`, [order.id,total]);
      return { saved, replay: false };
    });
    res.status(result.replay ? 200 : 201).json(result.saved);
  });

  app.post('/api/orders/:id/transition', async (req, res) => {
    const user = res.locals.user;
    const id = input(z.uuid(), req.params.id);
    const { status, tracking } = input(z.discriminatedUnion('status', [z.strictObject({ status: z.literal('shipped'), tracking: shortText }),
      z.strictObject({ status: z.enum(['packed', 'cancelled']) })]), req.body);
    requireRole(user, ...(status === 'cancelled' ? ['merchant', 'shopper'] : ['merchant']));
    const expected = status === 'shipped' ? 'packed' : 'placed';
    const saved = await transaction(pool, async (client) => {
      const { rows: [order] } = await client.query(`SELECT status FROM retail_orders WHERE id = $1
        AND ($2 = 'merchant' OR shopper_id = $3) FOR UPDATE`, [id,user.role,user.id]);
      if (!order) throw new Failure(404, 'Order not found.');
      if (order.status !== expected) throw new Failure(409, 'This order cannot make that transition.');
      if (status !== 'packed') {
        const { rows: items } = await client.query('SELECT sku,quantity FROM retail_order_items WHERE order_id = $1 ORDER BY sku', [id]);
        for (const { sku, quantity } of items) await client.query('UPDATE retail_products SET reserved = reserved - $2, stock = stock - $3 WHERE sku = $1',
          [sku,quantity,status === 'shipped' ? quantity : 0]);
      }
      await event(client, id, status, user.id);
      const { rows: [updated] } = await client.query(`UPDATE retail_orders SET status = $2, tracking = $3, updated_at = now()
        WHERE id = $1 RETURNING ${orderFields}`, [id,status,tracking ?? null]);
      return updated;
    });
    res.json(saved);
  });
});
