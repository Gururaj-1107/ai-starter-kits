import { z } from 'zod';
import { InvalidInput, serveLocal } from '../local-workspace/server.mjs';

const date = z.iso.date();
const id = z.coerce.number().int().positive();
const assignmentInput = z.strictObject({ title: z.string().trim().min(1).max(120), dueOn: date });
const sessionInput = z.strictObject({ assignmentId: z.number().int(), onDate: date, minutes: z.number().int().min(5).max(480) });

serveLocal('study-planner', new URL('./migrations/001-study.sql', import.meta.url), (app, db) => {
  // feature registrations
  app.get('/api/plan', (req, res) => {
    const week = date.parse(req.query.week);
    if (new Date(`${week}T00:00:00Z`).getUTCDay() !== 1) throw new InvalidInput('Use a Monday for the start of the week.');
    const assignments = db.prepare('SELECT id,title,due_on AS dueOn FROM assignments ORDER BY due_on,id').all();
    const sessions = db.prepare(`SELECT s.id,s.on_date AS onDate,s.minutes,s.completed,a.title
      FROM sessions s JOIN assignments a ON a.id=s.assignment_id
      WHERE s.on_date >= ? AND s.on_date < date(?, '+7 days') ORDER BY s.on_date,s.id`).all(week, week);
    res.json({ assignments, sessions, planned: sessions.reduce((sum, row) => sum + row.minutes, 0),
      completed: sessions.reduce((sum, row) => sum + (row.completed ? row.minutes : 0), 0) });
  });
  app.post('/api/assignments', (req, res) => {
    const { title, dueOn } = assignmentInput.parse(req.body);
    const result = db.prepare('INSERT INTO assignments(title,due_on) VALUES (?,?)').run(title, dueOn);
    res.status(201).json({ id: result.lastInsertRowid });
  });
  app.post('/api/sessions', (req, res) => {
    const { assignmentId, onDate, minutes } = sessionInput.parse(req.body);
    const assignment = db.prepare('SELECT due_on FROM assignments WHERE id=?').get(assignmentId);
    if (!assignment || onDate > assignment.due_on) throw new InvalidInput('Choose an assignment and a date by its deadline.');
    const result = db.prepare('INSERT INTO sessions(assignment_id,on_date,minutes) VALUES (?,?,?)').run(assignmentId, onDate, minutes);
    res.status(201).json({ id: result.lastInsertRowid });
  });
  app.patch('/api/sessions/:id', (req, res) => {
    const { completed } = z.strictObject({ completed: z.boolean() }).parse(req.body);
    const result = db.prepare('UPDATE sessions SET completed=? WHERE id=?').run(Number(completed), id.parse(req.params.id));
    if (!result.changes) return res.status(404).json({ error: 'Session not found.' });
    res.json({ completed });
  });
  app.post('/api/demo', (_req, res) => {
    const assignment = db.prepare(`INSERT OR IGNORE INTO assignments(id,title,due_on)
      VALUES (-1,'Practice statistics',date('now','weekday 1','+6 days'))`).run();
    if (assignment.changes) db.prepare(`INSERT INTO sessions(assignment_id,on_date,minutes,completed)
      VALUES (-1,date('now'),40,1),(-1,date('now'),30,0)`).run();
    res.json({ loaded: true });
  });
});
