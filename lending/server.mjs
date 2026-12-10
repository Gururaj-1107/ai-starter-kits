import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const identifier = z.uuid();
const equipment = z.strictObject({ tag: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,30}$/),
  name: z.string().trim().min(1).max(100) });
const loan = z.strictObject({ borrowerEmail: z.email().max(254), dueAt: z.iso.datetime() });

await serve('lending', new URL('./migrations/001-lending.sql', import.meta.url), (app, pool) => {
  app.get('/api/lending', async (_req, res) => {
    const user = res.locals.user;
    const [{ rows: equipment }, { rows: loans }] = await Promise.all([
      pool.query(`SELECT e.id, e.tag, e.name, NOT EXISTS (SELECT 1 FROM loans l
        WHERE l.equipment_id = e.id AND l.returned_at IS NULL) AS available FROM equipment e ORDER BY e.tag`),
      pool.query(`SELECT l.id, e.tag, e.name, l.due_at AS "dueAt", l.returned_at AS "returnedAt",
        (l.returned_at IS NULL AND l.due_at < now()) AS overdue
        FROM loans l JOIN equipment e ON e.id = l.equipment_id
        WHERE $1 = 'custodian' OR l.borrower_id = $2 ORDER BY l.checked_out_at DESC, l.id`, [user.role, user.id]),
    ]);
    res.json({ equipment, loans });
  });

  app.post('/api/equipment', async (req, res) => {
    requireRole(res.locals.user, 'custodian');
    const { tag, name } = input(equipment, req.body);
    const { rows: [created] } = await pool.query('INSERT INTO equipment (tag, name) VALUES ($1, $2) RETURNING id, tag, name', [tag, name]);
    res.status(201).json(created);
  });

  app.post('/api/equipment/:id/checkout', async (req, res) => {
    requireRole(res.locals.user, 'custodian');
    const id = input(identifier, req.params.id);
    const { borrowerEmail, dueAt } = input(loan, req.body);
    if (new Date(dueAt) <= new Date()) throw new Failure(400, 'Choose a future due time.');
    const { rows: [created] } = await pool.query(`INSERT INTO loans (equipment_id, borrower_id, due_at)
      SELECT e.id, u.id, $3 FROM equipment e CROSS JOIN "user" u JOIN staff_roles r ON r.user_id = u.id
      WHERE e.id = $1 AND u.email = $2 AND r.role = 'borrower' AND $3::timestamptz > now()
      RETURNING id, due_at AS "dueAt"`, [id, borrowerEmail.toLowerCase(), dueAt]);
    if (!created) throw new Failure(404, 'Available equipment and an authorized borrower are required.');
    res.status(201).json(created);
  });

  app.post('/api/loans/:id/return', async (req, res) => {
    requireRole(res.locals.user, 'custodian');
    const id = input(identifier, req.params.id);
    const { rows: [updated] } = await pool.query(`UPDATE loans SET returned_at = now()
      WHERE id = $1 AND returned_at IS NULL RETURNING id, returned_at AS "returnedAt"`, [id]);
    if (!updated) throw new Failure(409, 'This loan is no longer active.');
    res.json(updated);
  });
});
