import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const date = z.iso.date().refine((value) => value >= '1900-01-01');
const label = z.string().trim().min(1).max(100);
const schedule = z.strictObject({ plant: label, location: label, instructions: z.string().trim().min(1).max(500),
  startsOn: date, intervalDays: z.int().min(1).max(365) });
const completion = z.strictObject({ on: date, note: z.string().trim().max(500) });
const today = () => new Date().toISOString().slice(0, 10);
const scheduleColumns = `id, plant, location, instructions, to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
  interval_days AS "intervalDays"`;
const scheduled = '$1::date >= starts_on AND ($1::date - starts_on) % interval_days = 0';

await serve('plant-care', fileURLToPath(new URL('migrations/001-plant-care.sql', import.meta.url)), (app, pool) => {
  app.get('/api/rounds', async (req, res) => {
    requireRole(res.locals.user, 'coordinator', 'caretaker');
    const on = input(date, req.query.on ?? today());
    const { rows } = await pool.query(`SELECT ${scheduleColumns}, (${scheduled}) AS due,
      completed_at AS "completedAt", note FROM plant_schedules
      LEFT JOIN care_completions ON schedule_id = id AND due_on = $1::date ORDER BY location, plant, id`, [on]);
    res.json({ on, today: today(), schedules: rows });
  });

  app.post('/api/schedules', async (req, res) => {
    requireRole(res.locals.user, 'coordinator');
    const { plant, location, instructions, startsOn, intervalDays } = input(schedule, req.body);
    const { rows: [saved] } = await pool.query(`INSERT INTO plant_schedules (plant, location, instructions, starts_on, interval_days)
      VALUES ($1, $2, $3, $4, $5) RETURNING ${scheduleColumns}`, [plant, location, instructions, startsOn, intervalDays]);
    res.status(201).json(saved);
  });

  app.post('/api/schedules/:id/completions', async (req, res) => {
    requireRole(res.locals.user, 'coordinator', 'caretaker');
    const id = input(z.uuid(), req.params.id);
    const { on, note } = input(completion, req.body);
    if (on > today()) throw new Failure(422, 'Future care cannot be recorded as complete.');
    const { rows: [saved] } = await pool.query(`INSERT INTO care_completions (schedule_id, due_on, completed_by, note)
      SELECT id, $1::date, $3, $4 FROM plant_schedules WHERE id = $2 AND ${scheduled}
      ON CONFLICT (schedule_id, due_on) DO NOTHING RETURNING completed_at AS "completedAt", note`,
    [on, id, res.locals.user.id, note]);
    if (saved) return res.status(201).json(saved);
    const { rowCount } = await pool.query('SELECT 1 FROM care_completions WHERE schedule_id = $1 AND due_on = $2', [id, on]);
    if (rowCount) throw new Failure(409, 'This care task is already complete.');
    throw new Failure(422, 'This schedule has no care task on that date.');
  });
});
