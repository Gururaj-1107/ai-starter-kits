import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const slot = z.uuid();
const publication = z.strictObject({ service: z.string().trim().min(1).max(100), startsAt: z.iso.datetime() });

await serve('appointments', 'appointments/migrations/001-appointments.sql', (app, db) => {
  app.get('/api/appointments', async (_req, res) => {
    const user = res.locals.user;
    const { rows } = await db.query(`SELECT s.id,s.service,s.starts_at AS "startsAt",
        CASE WHEN b.client_id=$1 THEN 'mine' WHEN b.client_id IS NOT NULL THEN 'booked' ELSE 'available' END AS status
      FROM appointment_slots s LEFT JOIN booked_appointments b ON b.slot_id=s.id
      WHERE ($2 OR b.client_id IS NULL OR b.client_id=$1) AND s.starts_at>NOW()
      ORDER BY s.starts_at LIMIT 250`, [user.id, user.role === 'staff']);
    res.json(rows);
  });
  app.post('/api/appointments', async (req, res) => {
    requireRole(res.locals.user, 'staff');
    const { service, startsAt } = input(publication, req.body);
    const start = Date.parse(startsAt);
    if (start <= Date.now() || start % 1800000 !== 0) throw new Failure(400, 'Choose a future UTC half-hour boundary.');
    const { rows: [created] } = await db.query(`INSERT INTO appointment_slots(service,starts_at) VALUES ($1,$2)
      RETURNING id,service,starts_at AS "startsAt"`, [service, startsAt]);
    res.status(201).json(created);
  });
  app.post('/api/appointments/:id/book', async (req, res) => {
    requireRole(res.locals.user, 'client');
    const { rowCount } = await db.query(`INSERT INTO booked_appointments(slot_id,client_id)
      SELECT id,$2 FROM appointment_slots WHERE id=$1 AND starts_at>NOW()
      ON CONFLICT(slot_id) DO NOTHING`, [input(slot, req.params.id), res.locals.user.id]);
    if (!rowCount) throw new Failure(409, 'This slot is no longer available.');
    res.status(201).json({ booked: true });
  });
  app.delete('/api/appointments/:id/book', async (req, res) => {
    requireRole(res.locals.user, 'client');
    const { rowCount } = await db.query(`DELETE FROM booked_appointments b USING appointment_slots s
      WHERE b.slot_id=$1 AND b.client_id=$2 AND b.slot_id=s.id AND s.starts_at>NOW()`,
    [input(slot, req.params.id), res.locals.user.id]);
    if (!rowCount) throw new Failure(404, 'No cancellable booking found.');
    res.json({ cancelled: true });
  });
}, { defaultRole: 'client' });
