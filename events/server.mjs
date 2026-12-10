import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const identifier = z.uuid();
const event = z.strictObject({ title: z.string().trim().min(1).max(100), startsAt: z.iso.datetime(),
  capacity: z.number().int().min(1).max(1000) });

async function lockEvent(client, id) {
  const { rows: [event] } = await client.query('SELECT capacity, starts_at FROM events WHERE id = $1 FOR UPDATE', [id]);
  if (!event) throw new Failure(404, 'Event not found.');
  if (event.starts_at <= new Date()) throw new Failure(409, 'Registration closes when the event starts.');
  return event;
}

await serve('events', new URL('./migrations/001-events.sql', import.meta.url), (app, pool) => {
  app.get('/api/events', async (_req, res) => {
    const { rows } = await pool.query(`SELECT e.id, e.title, e.starts_at AS "startsAt", e.capacity,
      count(r.position) FILTER (WHERE r.status = 'confirmed')::int AS confirmed,
      count(r.position) FILTER (WHERE r.status = 'waitlisted')::int AS waiting,
      max(r.status) FILTER (WHERE r.user_id = $1) AS "myStatus"
      FROM events e LEFT JOIN registrations r ON r.event_id = e.id
      GROUP BY e.id ORDER BY e.starts_at, e.id`, [res.locals.user.id]);
    res.json(rows);
  });

  app.post('/api/events', async (req, res) => {
    requireRole(res.locals.user, 'organizer');
    const { title, startsAt, capacity } = input(event, req.body);
    if (new Date(startsAt) <= new Date()) throw new Failure(400, 'Choose a future start time.');
    const { rows: [created] } = await pool.query(`INSERT INTO events (title, starts_at, capacity)
      VALUES ($1, $2, $3) RETURNING id, title, starts_at AS "startsAt", capacity`, [title, startsAt, capacity]);
    res.status(201).json(created);
  });

  app.post('/api/events/:id/register', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'attendee');
    const id = input(identifier, req.params.id);
    const result = await transaction(pool, async (client) => {
      const { capacity } = await lockEvent(client, id);
      const { rows: [totals] } = await client.query(`SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
        max(status) FILTER (WHERE user_id = $2) AS existing FROM registrations WHERE event_id = $1`, [id, user.id]);
      if (totals.existing) return { status: totals.existing, created: false };
      const status = totals.confirmed < capacity ? 'confirmed' : 'waitlisted';
      await client.query('INSERT INTO registrations (event_id, user_id, status) VALUES ($1, $2, $3)', [id, user.id, status]);
      return { status, created: true };
    });
    res.status(result.created ? 201 : 200).json({ status: result.status });
  });

  app.delete('/api/events/:id/register', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'attendee');
    const id = input(identifier, req.params.id);
    await transaction(pool, async (client) => {
      await lockEvent(client, id);
      const { rows: [removed] } = await client.query('DELETE FROM registrations WHERE event_id = $1 AND user_id = $2 RETURNING status', [id, user.id]);
      if (removed?.status === 'confirmed') await client.query(`UPDATE registrations SET status = 'confirmed'
        WHERE position = (SELECT position FROM registrations WHERE event_id = $1 AND status = 'waitlisted'
          ORDER BY position LIMIT 1)`, [id]);
    });
    res.json({ status: null });
  });
});
