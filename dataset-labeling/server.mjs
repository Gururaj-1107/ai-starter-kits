import { z } from 'zod';
import { InvalidInput, serveLocal } from '../local-workspace/server.mjs';
import { parseCSV, stringifyCSV } from '../csv-review/csv.mjs';

const key = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,79}$/i);
serveLocal('dataset-labeling', new URL('./migrations/001-queue.sql', import.meta.url), (app, db) => {
  const insert = db.prepare('INSERT INTO queue(row_id,content) VALUES(?,?) ON CONFLICT(row_id) DO NOTHING');
  app.get('/api/queue', (_req, res) => res.json(db.prepare("SELECT row_id AS id,content,state,label FROM queue ORDER BY CASE state WHEN 'pending' THEN 0 WHEN 'deferred' THEN 1 ELSE 2 END,rowid").all()));
  app.post('/api/import', (req, res) => {
    const { csv } = z.strictObject({ csv: z.string().max(192000) }).parse(req.body);
    const { headers, rows } = parseCSV(csv);
    if (headers.join(',') !== 'id,text' || rows.some(([id, content]) => !key.safeParse(id).success || !content.trim())
      || new Set(rows.map(([id]) => id)).size !== rows.length) throw new InvalidInput('Use id,text headers, unique row IDs, and nonempty text.');
    db.exec('BEGIN');
    try {
      let added = 0;
      const lookup = db.prepare('SELECT content FROM queue WHERE row_id=?');
      const { count } = db.prepare('SELECT count(*) AS count FROM queue').get();
      for (const [id, content] of rows) {
        const current = lookup.get(id);
        if (current && current.content !== content) throw new InvalidInput('An existing ID has different text. Use a new ID.');
        if (current) continue;
        if (count + added >= 500) throw new InvalidInput('The queue can hold up to 500 rows.');
        added += insert.run(id, content).changes;
      }
      db.exec('COMMIT');
      res.json({ added });
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
  app.patch('/api/queue/:id', (req, res) => {
    const status = z.discriminatedUnion('state', [
      z.strictObject({ state: z.literal('labeled'), label: z.string().trim().min(1).max(80) }),
      z.strictObject({ state: z.enum(['pending', 'deferred']) }),
    ]).parse(req.body);
    const saved = db.prepare('UPDATE queue SET state=?,label=? WHERE row_id=?').run(status.state, status.label ?? null, key.parse(req.params.id));
    if (!saved.changes) return res.status(404).json({ error: 'Dataset row not found.' });
    res.json({ saved: true });
  });
  app.get('/api/export', (_req, res) => {
    const rows = db.prepare("SELECT row_id,label FROM queue WHERE state='labeled' ORDER BY rowid").all();
    res.type('text/csv').attachment('dataset-labels.csv').send(stringifyCSV([['id','label'], ...rows.map(({ row_id, label }) => [row_id, label])]));
  });
  app.post('/api/demo', (_req, res) => {
    for (const [id, content] of [['sample-01', 'A note about library hours'], ['sample-02', 'A question about student events']]) {
      if (db.prepare('SELECT count(*) AS count FROM queue').get().count < 500) insert.run(id, content);
    }
    res.json({ loaded: true });
  });
}, '220kb');
