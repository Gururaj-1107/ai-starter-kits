import { z } from 'zod';
import { serveLocal } from '../local-workspace/server.mjs';

serveLocal('grant-tracker', new URL('./migrations/001-grants.sql', import.meta.url), (app, db) => {
  // feature registrations
  app.get('/api/grants', (_req, res) => {
    const rows = db.prepare(`SELECT id,title,status,due_on AS dueOn,document_ready AS documentReady,
      status='draft' AND due_on<date('now') AS overdue FROM grants ORDER BY due_on,id`).all();
    const history = db.prepare('SELECT grant_id AS grantId,status,changed_at AS at FROM grant_history ORDER BY id').all();
    const byGrant = new Map();
    for (const entry of history) {
      if (!byGrant.has(entry.grantId)) byGrant.set(entry.grantId, []);
      byGrant.get(entry.grantId).push(entry);
    }
    res.json(rows.map((row) => ({ ...row, history: byGrant.get(row.id) ?? [] })));
  });
  app.post('/api/grants', (req, res) => {
    const { title, dueOn } = z.strictObject({ title: z.string().trim().min(1).max(160), dueOn: z.iso.date() }).parse(req.body);
    const saved = db.prepare('INSERT INTO grants(title,due_on) VALUES (?,?)').run(title, dueOn);
    res.status(201).json({ id: saved.lastInsertRowid });
  });
  app.patch('/api/grants/:id', (req, res) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const { status, documentReady } = z.strictObject({
      status: z.enum(['draft', 'submitted', 'awarded', 'declined']), documentReady: z.boolean(),
    }).parse(req.body);
    const changed = db.prepare(`UPDATE grants SET status=?,document_ready=? WHERE id=? AND
      ((status='draft' AND (?='draft' OR (?='submitted' AND ?=1))) OR
      (status='submitted' AND ? IN ('submitted','awarded','declined') AND ?=1) OR (status=? AND status IN ('awarded','declined') AND ?=1))`)
      .run(status, Number(documentReady), id, status, status, Number(documentReady), status, Number(documentReady), status, Number(documentReady));
    if (!changed.changes) return res.status(409).json({ error: 'This change is out of order. Mark the documents ready before submission.' });
    res.json({ saved: true });
  });
  app.post('/api/demo', (_req, res) => {
    db.exec(`INSERT OR IGNORE INTO grants(id,title,due_on) VALUES (-1,'Sample community garden grant',date('now','-1 day'))`);
    res.json({ loaded: true });
  });
});
