import { z } from 'zod';
import { InvalidInput, serveLocal } from '../local-workspace/server.mjs';

const stage = z.enum(['queued', 'reading', 'annotated']);
const id = z.coerce.number().int().positive();
const input = z.strictObject({ title: z.string().trim().min(1).max(180), topic: z.string().trim().min(1).max(70),
  doi: z.string().trim().max(190) });
const update = z.strictObject({ stage, notes: z.string().trim().max(3000) });

serveLocal('reading-library', new URL('./migrations/001-reading.sql', import.meta.url), (app, db) => {
  // feature registrations
  const list = db.prepare('SELECT * FROM papers ORDER BY topic COLLATE NOCASE, title COLLATE NOCASE, id');
  const add = db.prepare('INSERT INTO papers(title,topic,doi) VALUES (?,?,?) ON CONFLICT(doi) DO NOTHING');
  app.get('/api/papers', (_req, res) => res.json(list.all()));
  app.post('/api/papers', (req, res) => {
    const { title, topic, doi } = input.parse(req.body);
    const key = doi.toLowerCase().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/u, '');
    if (doi && !/^10\.\d{4,9}\/\S+$/u.test(key)) throw new InvalidInput('Enter a DOI or leave it blank.');
    const saved = add.run(title, topic, key || null);
    if (!saved.changes) return res.status(409).json({ error: 'This DOI is already in the library.' });
    res.status(201).json({ id: saved.lastInsertRowid });
  });
  app.patch('/api/papers/:id', (req, res) => {
    const { stage: next, notes } = update.parse(req.body);
    if (next === 'annotated' && !notes) throw new InvalidInput('Add an annotation before marking this paper annotated.');
    const saved = db.prepare('UPDATE papers SET stage=?,notes=? WHERE id=?').run(next, notes, id.parse(req.params.id));
    if (!saved.changes) return res.status(404).json({ error: 'Paper not found.' });
    res.json({ saved: true });
  });
  app.post('/api/demo', (_req, res) => {
    add.run('Synthetic paper on accessible dashboards', 'Accessibility', '10.9999/starter-demo');
    res.json({ loaded: true });
  });
});
