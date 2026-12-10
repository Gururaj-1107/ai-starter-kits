import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { calendarDate, price, shortText, skuCode } from '../ops/commerce.mjs';
import { Failure, input, requireRole } from '../ops/server.mjs';

const units = z.int().min(1).max(100000);
const uniqueSkus = (line) => z.array(line).min(1).max(20).refine((lines) => new Set(lines.map(({ sku }) => sku)).size === lines.length);
const supplierFields = z.strictObject({ code: skuCode, name: shortText, email: z.email().max(160).nullable() });
const orderFields = z.strictObject({ key: z.uuid(), supplierCode: skuCode, expectedOn: calendarDate,
  lines: uniqueSkus(z.strictObject({ sku: skuCode, units, unitCostCents: price })) });
const deliveryFields = z.strictObject({ key: z.uuid(), reference: shortText,
  lines: z.array(z.strictObject({ sku: skuCode, units, code: shortText, expiresOn: calendarDate.nullable() })).min(1).max(100)
    .refine((lines) => new Set(lines.map(({ sku, code }) => JSON.stringify([sku, code]))).size === lines.length) });
const deliverySummary = 'id, reference, received_at AS "receivedAt"';
const inactive = (status) => status === 'received' || status === 'cancelled';

export function registerPurchasing(app, pool) {
  app.get('/api/purchasing', async (_req, res) => {
    requireRole(res.locals.user, 'manager');
    const snapshot = await transaction(pool, async (client) => {
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const { rows: suppliers } = await client.query('SELECT code,name,contact_email AS email FROM grocery_suppliers ORDER BY name,code');
      const { rows: orders } = await client.query(`WITH listed_orders AS (
          SELECT * FROM grocery_purchase_orders WHERE status IN ('placed','partial')
          UNION ALL
          (SELECT * FROM grocery_purchase_orders WHERE status IN ('received','cancelled')
            ORDER BY placed_at DESC,id LIMIT 100)
        ) SELECT o.id,o.supplier_code AS "supplierCode",s.name AS supplier,o.status,o.expected_on::text AS "expectedOn",
        o.expected_on < CURRENT_DATE AND o.status IN ('placed','partial') AS overdue,
        (SELECT jsonb_agg(line ORDER BY line.sku) FROM (
          SELECT p.sku,p.name,l.ordered_units AS "orderedUnits",l.received_units AS "receivedUnits",l.unit_cost_cents AS "unitCostCents"
          FROM grocery_purchase_lines l JOIN grocery_products p USING(sku) WHERE l.order_id = o.id
        ) line) AS lines,
        (SELECT coalesce(jsonb_agg(delivery ORDER BY delivery."receivedAt",delivery.id), '[]'::jsonb) FROM (
          SELECT ${deliverySummary}, (SELECT jsonb_agg(item ORDER BY item.sku,item.code) FROM (
            SELECT l.sku,l.code,m.units,l.expires_on::text AS "expiresOn" FROM grocery_movements m JOIN grocery_lots l ON l.id = m.lot_id
            WHERE m.delivery_id = d.id
          ) item) AS lots FROM grocery_deliveries d WHERE d.order_id = o.id
        ) delivery) AS deliveries
        FROM listed_orders o JOIN grocery_suppliers s ON s.code = o.supplier_code
        ORDER BY o.status IN ('received','cancelled'),o.expected_on,o.placed_at DESC,o.id`);
      const { rows: replenishment } = await client.query(`WITH stock AS (
          SELECT sku,sum(remaining) AS sellable FROM grocery_lots
          WHERE expires_on IS NULL OR expires_on >= CURRENT_DATE GROUP BY sku
        ), incoming AS (
          SELECT sku,sum(ordered_units - received_units) AS units FROM grocery_purchase_lines
          JOIN grocery_purchase_orders ON id = order_id WHERE status IN ('placed','partial') GROUP BY sku
        ) SELECT p.sku,p.name,p.reorder_at AS "reorderAt",coalesce(stock.sellable,0)::text AS sellable,
          coalesce(incoming.units,0)::text AS incoming,
          greatest(p.reorder_at - coalesce(stock.sellable,0) - coalesce(incoming.units,0),0)::text AS shortfall
        FROM grocery_products p LEFT JOIN stock USING(sku) LEFT JOIN incoming USING(sku)
        ORDER BY greatest(p.reorder_at - coalesce(stock.sellable,0) - coalesce(incoming.units,0),0) DESC,p.name,p.sku`);
      return { suppliers, orders, replenishment };
    });
    res.json(snapshot);
  });

  app.post('/api/suppliers', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const { code, name, email } = input(supplierFields, req.body);
    await pool.query('INSERT INTO grocery_suppliers (code,name,contact_email) VALUES ($1,$2,$3)', [code,name,email]);
    res.status(201).json({ code });
  });

  app.post('/api/purchase-orders', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'manager');
    const { key, supplierCode, expectedOn, lines } = input(orderFields, req.body);
    const fingerprint = JSON.stringify({ supplierCode, expectedOn, lines: [...lines].sort((a,b) => a.sku.localeCompare(b.sku)) });
    const result = await transaction(pool, async (client) => {
      const { rows: [saved] } = await client.query(`INSERT INTO grocery_purchase_orders (supplier_code,expected_on,placed_by,order_key,fingerprint)
        SELECT code,$2,$3,$4,$5 FROM grocery_suppliers WHERE code = $1 ON CONFLICT (placed_by,order_key) DO NOTHING
        RETURNING id,status`, [supplierCode,expectedOn,user.id,key,fingerprint]);
      if (!saved) {
        const { rows: [existing] } = await client.query(`SELECT id,status,fingerprint FROM grocery_purchase_orders
          WHERE placed_by = $1 AND order_key = $2`, [user.id,key]);
        if (!existing) throw new Failure(404, 'Supplier not found.');
        if (existing.fingerprint !== fingerprint) throw new Failure(409, 'This order key already belongs to another purchase order.');
        return { order: { id: existing.id, status: existing.status }, replay: true };
      }
      const { rows: products } = await client.query('SELECT sku FROM grocery_products WHERE sku = ANY($1) ORDER BY sku FOR KEY SHARE', [lines.map(({ sku }) => sku)]);
      if (products.length !== lines.length) throw new Failure(404, 'A product on this order was not found.');
      for (const line of lines) {
        await client.query(`INSERT INTO grocery_purchase_lines (order_id,sku,ordered_units,unit_cost_cents)
          VALUES ($1,$2,$3,$4)`, [saved.id,line.sku,line.units,line.unitCostCents]);
      }
      return { order: saved, replay: false };
    });
    res.status(result.replay ? 200 : 201).json(result.order);
  });

  app.post('/api/purchase-orders/:id/receive', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'manager');
    const id = input(z.uuid(), req.params.id);
    const { key, reference, lines } = input(deliveryFields, req.body);
    const fingerprint = JSON.stringify({ reference, lines: [...lines].sort((a,b) =>
      a.sku.localeCompare(b.sku) || (a.code < b.code ? -1 : Number(a.code > b.code))) });
    const receivedUnits = new Map();
    for (const line of lines) receivedUnits.set(line.sku, (receivedUnits.get(line.sku) ?? 0) + line.units);
    const result = await transaction(pool, async (client) => {
      const { rows: [order] } = await client.query('SELECT status FROM grocery_purchase_orders WHERE id = $1 FOR UPDATE', [id]);
      if (!order) throw new Failure(404, 'Purchase order not found.');
      const { rows: [recorded] } = await client.query(`SELECT ${deliverySummary},fingerprint FROM grocery_deliveries
        WHERE order_id = $1 AND delivery_key = $2`, [id,key]);
      if (recorded) {
        if (recorded.fingerprint !== fingerprint) throw new Failure(409, 'This delivery key already belongs to another receipt.');
        const { fingerprint: _stored, ...delivery } = recorded;
        return { delivery, replay: true };
      }
      if (inactive(order.status)) throw new Failure(409, 'This order is closed for receiving.');
      const { rows: openLines } = await client.query('SELECT sku,ordered_units - received_units AS remaining FROM grocery_purchase_lines WHERE order_id = $1', [id]);
      for (const [sku, units] of receivedUnits) {
        const ordered = openLines.find((entry) => entry.sku === sku);
        if (!ordered || units > ordered.remaining) throw new Failure(409, `Receipt exceeds the open quantity for ${sku}.`);
      }
      const { rows: [delivery] } = await client.query(`INSERT INTO grocery_deliveries (order_id,delivery_key,reference,fingerprint,received_by)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (order_id,reference) DO NOTHING RETURNING ${deliverySummary}`, [id,key,reference,fingerprint,user.id]);
      if (!delivery) throw new Failure(409, 'That delivery reference is already on this order.');
      // Checkout locks products in this same database order before touching lots.
      const { rows: products } = await client.query('SELECT sku FROM grocery_products WHERE sku = ANY($1) ORDER BY sku FOR UPDATE', [[...receivedUnits.keys()]]);
      for (const { sku } of products) {
        for (const line of lines.filter((entry) => entry.sku === sku)) {
          const { rows: [lot] } = await client.query(`INSERT INTO grocery_lots (sku,code,expires_on,remaining)
            VALUES ($1,$2,$3,$4) ON CONFLICT (sku,code) DO UPDATE SET remaining = grocery_lots.remaining + EXCLUDED.remaining
            WHERE grocery_lots.expires_on IS NOT DISTINCT FROM EXCLUDED.expires_on RETURNING id`, [sku,line.code,line.expiresOn,line.units]);
          if (!lot) throw new Failure(409, `Lot ${line.code} already has a different expiry for ${sku}.`);
          await client.query(`INSERT INTO grocery_movements (lot_id,kind,units,actor,delivery_id)
            VALUES ($1,'receive',$2,$3,$4)`, [lot.id,line.units,user.id,delivery.id]);
        }
        await client.query('UPDATE grocery_purchase_lines SET received_units = received_units + $3 WHERE order_id = $1 AND sku = $2', [id,sku,receivedUnits.get(sku)]);
      }
      await client.query(`UPDATE grocery_purchase_orders SET status = CASE WHEN EXISTS (
        SELECT 1 FROM grocery_purchase_lines WHERE order_id = $1 AND received_units < ordered_units
      ) THEN 'partial' ELSE 'received' END WHERE id = $1`, [id]);
      return { delivery, replay: false };
    });
    res.status(result.replay ? 200 : 201).json(result.delivery);
  });

  app.post('/api/purchase-orders/:id/cancel', async (req, res) => {
    requireRole(res.locals.user, 'manager');
    const id = input(z.uuid(), req.params.id);
    const { rows: [order] } = await pool.query(`UPDATE grocery_purchase_orders
      SET status = 'cancelled',cancelled_at = now(),cancelled_by = $2 WHERE id = $1 AND status IN ('placed','partial')
      RETURNING id,status`, [id,res.locals.user.id]);
    if (!order) throw new Failure(409, 'Only an open order can be cancelled.');
    res.json(order);
  });
}
