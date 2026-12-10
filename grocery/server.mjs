import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { calendarDate, cartFingerprint, cartLines, confirmRetry, price, shortText, skuCode } from '../ops/commerce.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';
import { registerPurchasing } from './purchasing.mjs';

const departmentName = z.string().trim().min(1).max(40);
const productSchema = z.strictObject({ sku: skuCode, name: shortText, barcode: z.string().regex(/^\d{8,14}$/).nullable(),
  priceCents: price, reorderAt: z.int().min(0).max(100000), department: departmentName.default('General') });
const lotSchema = z.strictObject({ sku: skuCode, code: shortText, expiresOn: calendarDate.nullable(), units: z.int().min(1).max(100000) });
const checkoutSchema = z.strictObject({ key: z.uuid(), lines: cartLines });
const receiptFields = 'id, total_cents AS "totalCents", created_at AS "createdAt"';

const migrations = ['001-grocery.sql', '002-purchasing.sql', '003-departments.sql'].map((name) => fileURLToPath(new URL(`migrations/${name}`, import.meta.url)));

await serve('grocery', migrations, (app, pool) => {
  registerPurchasing(app, pool);
  app.get('/api/grocery', async (_req, res) => {
    const user = res.locals.user;
    requireRole(user, 'manager', 'cashier');
    const [{ rows: products }, { rows: lots }, { rows: sales }, { rows: movements }] = await Promise.all([
      pool.query(`SELECT p.sku, p.name, p.barcode, p.department, p.price_cents AS "priceCents", p.reorder_at AS "reorderAt",
        coalesce(sum(l.remaining) FILTER (WHERE l.expires_on IS NULL OR l.expires_on >= CURRENT_DATE), 0)::text AS available
        FROM grocery_products p LEFT JOIN grocery_lots l USING (sku) GROUP BY p.sku ORDER BY p.name, p.sku`),
      pool.query(`SELECT id, sku, code, expires_on::text AS "expiresOn", remaining,
        expires_on < CURRENT_DATE AS expired, expires_on BETWEEN CURRENT_DATE AND CURRENT_DATE + 7 AS "expiringSoon"
        FROM grocery_lots WHERE remaining > 0 ORDER BY expires_on NULLS LAST, id`),
      pool.query(`SELECT ${receiptFields}, (SELECT coalesce(jsonb_agg(line ORDER BY line.sequence), '[]'::jsonb)
        FROM (SELECT m.id AS sequence,l.sku,l.code,m.units,m.price_cents AS "priceCents" FROM grocery_movements m
          JOIN grocery_lots l ON m.lot_id = l.id WHERE m.receipt_id = grocery_receipts.id) line) AS allocations
        FROM grocery_receipts WHERE $1 = 'manager' OR actor = $2 ORDER BY created_at DESC,id LIMIT 30`, [user.role, user.id]),
      user.role === 'manager' ? pool.query(`SELECT m.id, l.sku, l.code, m.kind, m.units, d.reference AS "deliveryReference",
        m.created_at AS "createdAt" FROM grocery_movements m JOIN grocery_lots l ON l.id = m.lot_id
        LEFT JOIN grocery_deliveries d ON d.id = m.delivery_id ORDER BY m.id DESC LIMIT 50`) : { rows: [] },
    ]);
    res.json({ products, lots, sales, movements });
  });

  app.post('/api/products', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const { sku, name, barcode, priceCents, reorderAt, department } = input(productSchema, req.body);
    await pool.query(`INSERT INTO grocery_products (sku,name,barcode,price_cents,reorder_at,department)
      VALUES ($1,$2,$3,$4,$5,$6)`, [sku, name, barcode, priceCents, reorderAt, department]);
    res.status(201).json({ sku });
  });

  app.post('/api/products/:sku/department', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const sku = input(skuCode, req.params.sku);
    const { department } = input(z.strictObject({ department: departmentName }), req.body);
    const { rowCount } = await pool.query('UPDATE grocery_products SET department = $2 WHERE sku = $1', [sku, department]);
    if (!rowCount) throw new Failure(404, 'Product not found.');
    res.json({ sku, department });
  });

  app.post('/api/lots', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const { sku, code, expiresOn, units } = input(lotSchema, req.body);
    const id = await transaction(pool, async (client) => {
      const { rows: [lot] } = await client.query(`INSERT INTO grocery_lots (sku,code,expires_on,remaining)
        SELECT sku,$2,$3,$4 FROM grocery_products WHERE sku = $1 RETURNING id`, [sku, code, expiresOn, units]);
      if (!lot) throw new Failure(404, 'Product not found.');
      await client.query("INSERT INTO grocery_movements (lot_id,kind,units,actor) VALUES ($1,'receive',$2,$3)", [lot.id, units, res.locals.user.id]);
      return lot.id;
    });
    res.status(201).json({ id });
  });

  app.post('/api/lots/:id/discard', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const id = input(z.uuid(), req.params.id);
    await transaction(pool, async (client) => {
      const { rows: [lot] } = await client.query('SELECT remaining FROM grocery_lots WHERE id = $1 AND remaining > 0 FOR UPDATE', [id]);
      if (!lot) throw new Failure(409, 'No stock remains in this lot.');
      await client.query('UPDATE grocery_lots SET remaining = 0 WHERE id = $1', [id]);
      await client.query("INSERT INTO grocery_movements (lot_id,kind,units,actor) VALUES ($1,'discard',$2,$3)", [id, lot.remaining, res.locals.user.id]);
    });
    res.json({ discarded: true });
  });

  app.post('/api/checkout', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'manager', 'cashier');
    const { key, lines } = input(checkoutSchema, req.body);
    const fingerprint = cartFingerprint(lines);
    const result = await transaction(pool, async (client) => {
      const { rows: [receipt] } = await client.query(`INSERT INTO grocery_receipts (actor,checkout_key,fingerprint) VALUES ($1,$2,$3)
        ON CONFLICT (actor,checkout_key) DO NOTHING RETURNING id`, [user.id, key, fingerprint]);
      if (!receipt) {
        const { rows: [existing] } = await client.query(`SELECT ${receiptFields}, fingerprint FROM grocery_receipts WHERE actor = $1 AND checkout_key = $2`, [user.id, key]);
        const { fingerprint: stored, ...saved } = existing;
        confirmRetry(stored, fingerprint);
        return { receipt: saved, replay: true };
      }
      const { rows: products } = await client.query('SELECT sku, price_cents FROM grocery_products WHERE sku = ANY($1) ORDER BY sku FOR UPDATE', [lines.map(({ sku }) => sku)]);
      if (products.length !== lines.length) throw new Failure(404, 'A product in the cart is unavailable.');
      let total = 0;
      for (const product of products) {
        let needed = lines.find(({ sku }) => sku === product.sku).quantity;
        const { rows: lots } = await client.query(`SELECT id, remaining FROM grocery_lots WHERE sku = $1 AND remaining > 0
          AND (expires_on IS NULL OR expires_on >= CURRENT_DATE) ORDER BY expires_on NULLS LAST, id FOR UPDATE`, [product.sku]);
        for (const lot of lots) {
          const units = Math.min(needed, lot.remaining);
          await client.query('UPDATE grocery_lots SET remaining = remaining - $2 WHERE id = $1', [lot.id, units]);
          await client.query(`INSERT INTO grocery_movements (lot_id,kind,units,actor,receipt_id,price_cents)
            VALUES ($1,'sale',$2,$3,$4,$5)`, [lot.id, units, user.id, receipt.id, product.price_cents]);
          total += units * product.price_cents;
          needed -= units;
          if (!needed) break;
        }
        if (needed) throw new Failure(409, `Insufficient sellable stock for ${product.sku}.`);
      }
      const { rows: [saved] } = await client.query(`UPDATE grocery_receipts SET total_cents = $2 WHERE id = $1 RETURNING ${receiptFields}`, [receipt.id, total]);
      return { receipt: saved, replay: false };
    });
    res.status(result.replay ? 200 : 201).json(result.receipt);
  });
}, { bodyLimit: '80kb' });
