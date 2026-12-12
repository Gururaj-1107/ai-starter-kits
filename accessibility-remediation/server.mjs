import { z } from 'zod';
import { serveLocal } from '../local-workspace/server.mjs';

const severity = z.enum(['low', 'moderate', 'high']);
const id = z.coerce.number().int();
serveLocal('accessibility-remediation', new URL('./migrations/001-findings.sql', import.meta.url), (app, db) => {
  app.get('/api/findings', (_req, res) => res.json(db.prepare('SELECT id,title,location,severity,duplicate_of AS duplicateOf,verification FROM findings ORDER BY id DESC').all()));
  app.post('/api/findings', (req, res) => {
    const { title, location, severity: level } = z.strictObject({ title: z.string().trim().min(1).max(160),
      location: z.string().trim().min(1).max(180), severity }).parse(req.body);
    const saved = db.prepare('INSERT INTO findings(title,location,severity) VALUES (?,?,?)').run(title, location, level);
    res.status(201).json({ id: saved.lastInsertRowid });
  });
  app.post('/api/findings/:id/verify', (req, res) => {
    const { notes } = z.strictObject({ notes: z.string().trim().min(1).max(1000) }).parse(req.body);
    const saved = db.prepare('UPDATE findings SET verification=? WHERE id=? AND duplicate_of IS NULL AND verification IS NULL').run(notes, id.parse(req.params.id));
    if (!saved.changes) return res.status(409).json({ error: 'Only an open canonical finding can be verified.' });
    res.json({ closed: true });
  });
  app.post('/api/findings/:id/duplicate', (req, res) => {
    const { target } = z.strictObject({ target: z.number().int() }).parse(req.body);
    const saved = db.prepare(`UPDATE findings SET duplicate_of=$target WHERE id=$id AND id<>$target
      AND duplicate_of IS NULL AND verification IS NULL
      AND EXISTS(SELECT 1 FROM findings WHERE id=$target AND duplicate_of IS NULL)
      AND NOT EXISTS(SELECT 1 FROM findings AS other WHERE other.duplicate_of=$id)`).run({ $target: target, $id: id.parse(req.params.id) });
    if (!saved.changes) return res.status(409).json({ error: 'Choose a different canonical finding. Existing duplicate links must stay valid.' });
    res.json({ linked: true });
  });
  app.post('/api/demo', (_req, res) => {
    db.exec("INSERT OR IGNORE INTO findings(id,title,location,severity) VALUES(-1,'Search control has no accessible name','Sample catalog','high')");
    res.json({ loaded: true });
  });
});
