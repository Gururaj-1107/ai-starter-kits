import { z } from 'zod';
import { InvalidInput, serveLocal } from '../local-workspace/server.mjs';

const id = z.coerce.number().int();
const title = z.string().trim().min(1).max(120);
const list = z.array(title).min(1).max(16).refine((rows) => new Set(rows).size === rows.length);
const unmarshal = (report) => ({ ...report, items: JSON.parse(report.items), completed: JSON.parse(report.completed) });
serveLocal('field-inspection', new URL('./migrations/001-inspections.sql', import.meta.url), (app, db) => {
  app.get('/api/workspace', (_req, res) => res.json({
    checklists: db.prepare('SELECT * FROM checklists ORDER BY id DESC').all().map((row) => ({ ...row, items: JSON.parse(row.items) })),
    reports: db.prepare('SELECT id,site,checklist,version,items,completed,finalized_at AS finalizedAt FROM reports ORDER BY id DESC').all().map(unmarshal),
  }));
  const checklist = z.strictObject({ title, items: list });
  app.post('/api/checklists', (req, res) => {
    const item = checklist.parse(req.body);
    const saved = db.prepare('INSERT INTO checklists(title,items) VALUES (?,?)').run(item.title, JSON.stringify(item.items));
    res.status(201).json({ id: saved.lastInsertRowid });
  });
  app.put('/api/checklists/:id', (req, res) => {
    const { title: name, items, version } = checklist.extend({ version: z.number().int().positive() }).parse(req.body);
    const updated = db.prepare('UPDATE checklists SET title=?,items=?,version=version+1 WHERE id=? AND version=?')
      .run(name, JSON.stringify(items), id.parse(req.params.id), version);
    if (!updated.changes) return res.status(409).json({ error: 'Checklist is unavailable or has changed.' });
    res.json({ saved: true });
  });
  app.post('/api/reports', (req, res) => {
    const { site, checklistId } = z.strictObject({ site: title, checklistId: z.number().int() }).parse(req.body);
    const saved = db.prepare('INSERT INTO reports(site,checklist,version,items) SELECT ?,title,version,items FROM checklists WHERE id=?').run(site, checklistId);
    if (!saved.changes) return res.status(404).json({ error: 'Checklist not found.' });
    res.status(201).json({ id: saved.lastInsertRowid });
  });
  app.put('/api/reports/:id', (req, res) => {
    const key = id.parse(req.params.id);
    const { completed, finalize } = z.strictObject({ completed: z.array(title).max(16), finalize: z.boolean() }).parse(req.body);
    const item = db.prepare('SELECT items, finalized_at FROM reports WHERE id=?').get(key);
    if (!item || item.finalized_at) return res.status(409).json({ error: 'Only a draft inspection can be edited.' });
    const items = JSON.parse(item.items);
    if (new Set(completed).size !== completed.length || completed.some((label) => !items.includes(label))
      || (finalize && completed.length !== items.length)) throw new InvalidInput('Complete every original checklist item before finalizing.');
    db.prepare("UPDATE reports SET completed=?,finalized_at=CASE WHEN ? THEN datetime('now') ELSE NULL END WHERE id=?")
      .run(JSON.stringify(completed), Number(finalize), key);
    res.json({ finalized: finalize });
  });
  app.post('/api/demo', (_req, res) => {
    db.exec(`INSERT OR IGNORE INTO checklists(id,title,items) VALUES(-1,'Sample site opening','["Check entrance","Confirm signage"]')`);
    res.json({ loaded: true });
  });
});
