import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';
import { transaction } from '../ops/database.mjs';

const code = z.string().trim().regex(/^[A-Z0-9-]{1,24}$/);
const entity = z.strictObject({ code, name: z.string().trim().min(1).max(80) });
const movement = z.strictObject({ key: z.uuid(), sku: code, from: code.nullable(), to: code.nullable(), quantity: z.number().int().min(1).max(1_000_000) })
  .refine(({ from, to }) => from !== to);

await serve('inventory', [new URL('./migrations/001-inventory.sql', import.meta.url),
  new URL('./migrations/002-reorder-threshold.sql', import.meta.url)], (app, pool) => {
  app.get('/api/inventory', async (_req, res) => {
    const [products, locations, stock, history, lowStock] = await Promise.all([
      pool.query('SELECT * FROM products ORDER BY sku'), pool.query('SELECT * FROM locations ORDER BY code'),
      pool.query('SELECT * FROM stock ORDER BY sku, location'), pool.query('SELECT * FROM movements ORDER BY id DESC LIMIT 50'),
      pool.query(`SELECT p.sku, l.code AS location, coalesce(s.quantity, 0) AS quantity, p.reorder_at AS threshold
        FROM products p CROSS JOIN locations l LEFT JOIN stock s ON s.sku = p.sku AND s.location = l.code
        WHERE coalesce(s.quantity, 0) < p.reorder_at ORDER BY p.sku, l.code`),
    ]);
    res.json({ products: products.rows, locations: locations.rows, stock: stock.rows, history: history.rows, lowStock: lowStock.rows });
  });
  app.patch('/api/products/:sku/reorder', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const sku = input(code, req.params.sku);
    const { threshold } = input(z.strictObject({ threshold: z.number().int().min(0).max(1_000_000).nullable() }), req.body);
    const { rows: [updated] } = await pool.query('UPDATE products SET reorder_at = $2 WHERE sku = $1 RETURNING *', [sku, threshold]);
    if (!updated) throw new Failure(404, 'Unknown product.');
    res.json(updated);
  });
  for (const { route, sql } of [
    { route: 'products', sql: 'INSERT INTO products VALUES ($1, $2) RETURNING *' },
    { route: 'locations', sql: 'INSERT INTO locations VALUES ($1, $2) RETURNING *' },
  ]) app.post(`/api/${route}`, async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const { code, name } = input(entity, req.body);
    res.status(201).json((await pool.query(sql, [code, name])).rows[0]);
  });
  app.post('/api/movements', async (req, res) => {
    const { key, sku, from, to, quantity } = input(movement, req.body);
    const user = res.locals.user;
    if (from && to) requireRole(user, 'manager');
    const result = await transaction(pool, async (db) => {
      // A small single-team ledger uses one transaction lock so every movement is ordered.
      await db.query('SELECT pg_advisory_xact_lock(591663, 1)');
      const { rows: [previous] } = await db.query('SELECT * FROM movements WHERE idempotency_key = $1', [key]);
      if (previous) {
        if (previous.actor_id !== user.id || previous.sku !== sku || previous.from_location !== from || previous.to_location !== to
          || previous.quantity !== quantity) throw new Failure(409, 'That movement key belongs to a different request.');
        return { row: previous, created: false };
      }
      if (!(await db.query('SELECT 1 FROM products WHERE sku = $1', [sku])).rowCount) throw new Failure(400, 'Unknown product.');
      const required = [from, to].filter(Boolean);
      if ((await db.query('SELECT code FROM locations WHERE code = ANY($1)', [required])).rowCount !== required.length) {
        throw new Failure(400, 'Unknown location.');
      }
      if (from && !(await db.query('UPDATE stock SET quantity = quantity - $3 WHERE sku = $1 AND location = $2 AND quantity >= $3',
        [sku, from, quantity])).rowCount) throw new Failure(409, 'Insufficient stock at the source location.');
      if (to) await db.query(`INSERT INTO stock VALUES ($1, $2, $3)
        ON CONFLICT (sku, location) DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity`, [sku, to, quantity]);
      const { rows: [row] } = await db.query(`INSERT INTO movements(idempotency_key, sku, from_location, to_location, quantity, actor_id)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [key, sku, from, to, quantity, user.id]);
      return { row, created: true };
    });
    res.status(result.created ? 201 : 200).json(result.row);
  });
});
