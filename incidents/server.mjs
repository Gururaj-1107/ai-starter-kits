import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';
import { transaction } from '../ops/database.mjs';

const title = z.string().trim().min(1).max(140);
const note = z.string().trim().min(1).max(1000);
const id = z.uuid();
const report = z.strictObject({ title, severity: z.number().int().min(1).max(4) });
const transition = z.strictObject({ status: z.enum(['mitigating', 'resolved']), note });

await serve('incidents', new URL('./migrations/001-incidents.sql', import.meta.url), (app, pool) => {
  app.get('/api/incidents', async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM incidents ORDER BY created_at DESC, id LIMIT 100');
    res.json(rows);
  });
  app.get('/api/metrics', async (_req, res) => {
    const { rows: [metrics] } = await pool.query(`SELECT count(*) FILTER (WHERE status != 'resolved')::int AS open,
      round(avg(extract(epoch FROM acknowledged_at - created_at)))::int AS "meanAcknowledgeSeconds",
      round(avg(extract(epoch FROM resolved_at - created_at)))::int AS "meanResolveSeconds" FROM incidents`);
    res.json(metrics);
  });
  app.post('/api/incidents', async (req, res) => {
    const { id: actor } = res.locals.user;
    requireRole(res.locals.user, 'responder');
    const definition = input(report, req.body);
    const created = await transaction(pool, async (db) => {
      const { rows: [item] } = await db.query('INSERT INTO incidents(id,title,severity,owner_id) VALUES ($1,$2,$3,$4) RETURNING *',
        [crypto.randomUUID(), definition.title, definition.severity, actor]);
      await db.query("INSERT INTO incident_events(incident_id,kind,actor_id,note) VALUES ($1,'opened',$2,'Incident opened.')", [item.id, actor]);
      return item;
    });
    res.status(201).json(created);
  });
  app.get('/api/incidents/:id/events', async (req, res) => {
    const incident = input(id, req.params.id);
    if (!(await pool.query('SELECT 1 FROM incidents WHERE id = $1', [incident])).rowCount) throw new Failure(404, 'Incident not found.');
    res.json((await pool.query('SELECT * FROM incident_events WHERE incident_id = $1 ORDER BY id DESC LIMIT 100', [incident])).rows);
  });
  app.post('/api/incidents/:id/transition', async (req, res) => {
    requireRole(res.locals.user, 'responder');
    const actor = res.locals.user.id;
    const incident = input(id, req.params.id);
    const next = input(transition, req.body);
    const previous = next.status === 'mitigating' ? 'open' : 'mitigating';
    const updated = await transaction(pool, async (db) => {
      const { rows: [item] } = await db.query(`UPDATE incidents SET status = $2,
          acknowledged_at = CASE WHEN $2 = 'mitigating' THEN now() ELSE acknowledged_at END,
          resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE resolved_at END
        WHERE id = $1 AND status = $3 RETURNING *`, [incident, next.status, previous]);
      if (!item) throw new Failure(409, 'That transition is no longer available.');
      await db.query('INSERT INTO incident_events(incident_id,kind,actor_id,note) VALUES ($1,$2,$3,$4)', [incident, next.status, actor, next.note]);
      return item;
    });
    res.json(updated);
  });
  app.put('/api/incidents/:id/owner', async (req, res) => {
    requireRole(res.locals.user, 'responder');
    const incident = input(id, req.params.id);
    const { userId } = input(z.strictObject({ userId: z.string().min(1).max(128) }), req.body);
    const { id: actor } = res.locals.user;
    const updated = await transaction(pool, async (db) => {
      if (!(await db.query("SELECT 1 FROM staff_roles WHERE user_id = $1 AND role = 'responder'", [userId])).rowCount) {
        throw new Failure(400, 'Choose a registered responder.');
      }
      const { rows: [item] } = await db.query("UPDATE incidents SET owner_id = $2 WHERE id = $1 AND status != 'resolved' RETURNING *", [incident, userId]);
      if (!item) throw new Failure(409, 'That incident cannot be reassigned.');
      await db.query("INSERT INTO incident_events(incident_id,kind,actor_id,note) VALUES ($1,'ownership',$2,$3)", [incident, actor, `Assigned to ${userId}`]);
      return item;
    });
    res.json(updated);
  });
  app.get('/api/responders', async (_req, res) => {
    res.json((await pool.query(`SELECT u.id, u.name FROM staff_roles r JOIN "user" u ON u.id = r.user_id
      WHERE r.role = 'responder' ORDER BY u.name, u.id LIMIT 100`)).rows);
  });
});
