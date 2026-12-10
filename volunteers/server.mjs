import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const identifier = z.uuid();
const shift = z.strictObject({ title: z.string().trim().min(1).max(100), location: z.string().trim().min(1).max(100),
  startsAt: z.iso.datetime(), capacity: z.number().int().min(1).max(1000) });

async function lockShift(client, id) {
  const { rows: [shift] } = await client.query('SELECT capacity, starts_at FROM shifts WHERE id = $1 FOR UPDATE', [id]);
  if (!shift) throw new Failure(404, 'Shift not found.');
  if (shift.starts_at <= new Date()) throw new Failure(409, 'Signup changes close when the shift starts.');
  return shift;
}

await serve('volunteers', new URL('./migrations/001-volunteers.sql', import.meta.url), (app, pool) => {
  app.get('/api/volunteers', async (_req, res) => {
    const { rows } = await pool.query(`SELECT s.id, s.title, s.location, s.starts_at AS "startsAt", s.capacity,
      count(r.volunteer_id)::int AS assigned, s.capacity - count(r.volunteer_id)::int AS open,
      count(r.volunteer_id) FILTER (WHERE r.volunteer_id = $1) > 0 AS "mySignup"
      FROM shifts s LEFT JOIN signups r ON r.shift_id = s.id GROUP BY s.id ORDER BY s.starts_at, s.id`, [res.locals.user.id]);
    res.json(rows);
  });

  app.post('/api/volunteers', async (req, res) => {
    requireRole(res.locals.user, 'coordinator');
    const { title, location, startsAt, capacity } = input(shift, req.body);
    if (new Date(startsAt) <= new Date()) throw new Failure(400, 'Choose a future start time.');
    const { rows: [created] } = await pool.query(`INSERT INTO shifts (title, location, starts_at, capacity)
      VALUES ($1, $2, $3, $4) RETURNING id, title, location, starts_at AS "startsAt", capacity`, [title, location, startsAt, capacity]);
    res.status(201).json(created);
  });

  app.post('/api/volunteers/:id/signup', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'volunteer');
    const id = input(identifier, req.params.id);
    await transaction(pool, async (client) => {
      const { capacity } = await lockShift(client, id);
      const { rowCount } = await client.query(`INSERT INTO signups (shift_id, volunteer_id) SELECT $1, $2
        WHERE (SELECT count(*) FROM signups WHERE shift_id = $1) < $3 ON CONFLICT DO NOTHING`, [id, user.id, capacity]);
      if (!rowCount) throw new Failure(409, 'This shift is full or you have already signed up.');
    });
    res.status(201).json({ joined: true });
  });

  app.delete('/api/volunteers/:id/signup', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'volunteer');
    const id = input(identifier, req.params.id);
    await transaction(pool, async (client) => {
      await lockShift(client, id);
      await client.query('DELETE FROM signups WHERE shift_id = $1 AND volunteer_id = $2', [id, user.id]);
    });
    res.json({ joined: false });
  });
});
