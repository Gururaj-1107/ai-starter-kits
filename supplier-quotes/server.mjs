import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import { transaction } from '../ops/database.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const title = z.string().trim().min(1).max(120);
const notes = z.string().trim().max(1000);
const requestFields = z.strictObject({ title, description: notes.min(1), currency: z.enum(['USD', 'EUR', 'GBP']) });
const quoteFields = z.strictObject({ supplier: title, amountCents: z.int().min(1).max(999999999),
  leadDays: z.int().min(0).max(3650), notes });
const selectionFields = z.strictObject({ quoteId: z.uuid(), rationale: notes.min(1) });
const summary = `id, title, description, currency, created_at AS "createdAt",
  selected_quote_id AS "selectedQuoteId", rationale, selected_at AS "selectedAt"`;
const quoteSummary = 'id, supplier, amount_cents AS "amountCents", lead_days AS "leadDays", notes';

async function openOwnedRequest(client, id, userId) {
  const { rows: [request] } = await client.query(`SELECT selected_quote_id FROM purchase_requests
    WHERE id = $1 AND owner_id = $2 FOR UPDATE`, [id, userId]);
  if (!request) throw new Failure(404, 'Purchase request not found.');
  if (request.selected_quote_id) throw new Failure(409, 'A supplier has already been selected.');
}

await serve('supplier-quotes', fileURLToPath(new URL('migrations/001-supplier-quotes.sql', import.meta.url)), (app, pool) => {
  app.get('/api/purchase-requests', async (_req, res) => {
    const { id, role } = res.locals.user;
    requireRole(res.locals.user, 'requester', 'reviewer');
    const filter = role === 'reviewer' ? '' : 'WHERE owner_id = $1';
    const { rows } = await pool.query(`SELECT ${summary} FROM purchase_requests ${filter} ORDER BY created_at DESC, id DESC`,
      role === 'reviewer' ? [] : [id]);
    res.json(rows);
  });

  app.get('/api/purchase-requests/:id', async (req, res) => {
    const id = input(z.uuid(), req.params.id);
    const user = res.locals.user;
    requireRole(user, 'requester', 'reviewer');
    const { rows: [request] } = await pool.query(`SELECT ${summary},
      (SELECT coalesce(jsonb_agg(quote ORDER BY quote."amountCents", quote.supplier, quote.id), '[]'::jsonb)
       FROM (SELECT ${quoteSummary} FROM supplier_quotes WHERE request_id = $1) quote) AS quotes
      FROM purchase_requests WHERE id = $1 AND ($2 = 'reviewer' OR owner_id = $3)`, [id, user.role, user.id]);
    if (!request) throw new Failure(404, 'Purchase request not found.');
    res.json(request);
  });

  app.post('/api/purchase-requests', async (req, res) => {
    requireRole(res.locals.user, 'requester');
    const { title, description, currency } = input(requestFields, req.body);
    const { rows: [request] } = await pool.query(`INSERT INTO purchase_requests (owner_id, title, description, currency)
      VALUES ($1, $2, $3, $4) RETURNING ${summary}`, [res.locals.user.id, title, description, currency]);
    res.status(201).json(request);
  });

  app.post('/api/purchase-requests/:id/quotes', async (req, res) => {
    requireRole(res.locals.user, 'requester');
    const id = input(z.uuid(), req.params.id);
    const { supplier, amountCents, leadDays, notes } = input(quoteFields, req.body);
    const quote = await transaction(pool, async (client) => {
      await openOwnedRequest(client, id, res.locals.user.id);
      const { rows: [saved] } = await client.query(`INSERT INTO supplier_quotes (request_id, supplier, amount_cents, lead_days, notes)
        VALUES ($1, $2, $3, $4, $5) RETURNING ${quoteSummary}`, [id, supplier, amountCents, leadDays, notes]);
      return saved;
    });
    res.status(201).json(quote);
  });

  app.post('/api/purchase-requests/:id/selection', async (req, res) => {
    requireRole(res.locals.user, 'requester');
    const id = input(z.uuid(), req.params.id);
    const { quoteId, rationale } = input(selectionFields, req.body);
    const selection = await transaction(pool, async (client) => {
      await openOwnedRequest(client, id, res.locals.user.id);
      const { rows: [saved] } = await client.query(`UPDATE purchase_requests
        SET selected_quote_id = $2, rationale = $3, selected_at = now()
        WHERE id = $1 AND EXISTS (SELECT 1 FROM supplier_quotes WHERE request_id = $1 AND id = $2)
        RETURNING ${summary}`, [id, quoteId, rationale]);
      if (!saved) throw new Failure(422, 'Select a quote from this purchase request.');
      return saved;
    });
    res.json(selection);
  });
});
