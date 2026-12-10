import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const name = z.string().trim().min(1).max(120);
const job = z.strictObject({ title: name, client: name, quantity: z.int().min(1).max(100000),
  dueOn: z.iso.date().refine((date) => date >= '1900-01-01'), instructions: z.string().trim().max(900) });
const columns = `id, title, client, quantity, to_char(due_on, 'YYYY-MM-DD') AS "dueOn", instructions,
  status, assigned_to AS "assignedTo", updated_at AS "updatedAt"`;
const transitions = {
  claim: { role: 'operator', change: "status = 'printing', assigned_to = $2", condition: "status = 'queued'" },
  ready: { role: 'operator', change: "status = 'ready'", condition: "status = 'printing' AND assigned_to = $2" },
  collect: { role: 'dispatcher', change: "status = 'collected'", condition: "status = 'ready'" },
};

await serve('print-jobs', fileURLToPath(new URL('migrations/001-print-jobs.sql', import.meta.url)), (app, pool) => {
  app.get('/api/jobs', async (_req, res) => {
    requireRole(res.locals.user, 'dispatcher', 'operator');
    const { rows } = await pool.query(`SELECT ${columns} FROM print_jobs ORDER BY status = 'collected', due_on, id`);
    res.json(rows);
  });
  app.post('/api/jobs', async (req, res) => {
    requireRole(res.locals.user, 'dispatcher');
    const { title, client, quantity, dueOn, instructions } = input(job, req.body);
    const { rows: [saved] } = await pool.query(`INSERT INTO print_jobs(title, client, quantity, due_on, instructions)
      VALUES ($1, $2, $3, $4, $5) RETURNING ${columns}`, [title, client, quantity, dueOn, instructions]);
    res.status(201).json(saved);
  });
  app.post('/api/jobs/:id/:action', async (req, res) => {
    const id = input(z.uuid(), req.params.id);
    const action = input(z.enum(['claim', 'ready', 'collect']), req.params.action);
    const { role, change, condition } = transitions[action];
    const user = res.locals.user;
    requireRole(user, role);
    const args = action === 'collect' ? [id] : [id, user.id];
    const { rows: [saved] } = await pool.query(`UPDATE print_jobs SET ${change}, updated_at = now()
      WHERE id = $1 AND ${condition} RETURNING ${columns}`, args);
    if (!saved) throw new Failure(409, 'This job cannot make that transition. Refresh the queue to see its current status.');
    res.json(saved);
  });
});
