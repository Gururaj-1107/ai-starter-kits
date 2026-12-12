import { z } from 'zod';
import { serveLocal } from '../local-workspace/server.mjs';

const entry = z.strictObject({ label: z.string().trim().min(1).max(120), category: z.string().trim().min(1).max(50),
  kind: z.enum(['income', 'expense']), cents: z.number().int().min(1).max(100000000), postedOn: z.iso.date() });
const month = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/u);

serveLocal('budget-ledger', new URL('./migrations/001-budget.sql', import.meta.url), (app, db) => {
  app.get('/api/ledger', (req, res) => {
    const key = month.parse(req.query.month);
    const rows = db.prepare(`SELECT id,label,category,kind,cents,posted_on AS postedOn FROM entries
      WHERE posted_on >= ? AND posted_on <= ? ORDER BY posted_on DESC,id DESC`).all(`${key}-01`, `${key}-31`);
    const totals = db.prepare(`SELECT kind,category,sum(cents) AS cents FROM entries
      WHERE posted_on >= ? AND posted_on <= ? GROUP BY kind,category ORDER BY kind,category`).all(`${key}-01`, `${key}-31`);
    const income = totals.filter((row) => row.kind === 'income').reduce((sum, row) => sum + row.cents, 0);
    const expenses = totals.filter((row) => row.kind === 'expense').reduce((sum, row) => sum + row.cents, 0);
    res.json({ rows, totals, income, expenses, net: income - expenses });
  });
  app.post('/api/entries', (req, res) => {
    const { label, category, kind, cents, postedOn } = entry.parse(req.body);
    const saved = db.prepare('INSERT INTO entries(label,category,kind,cents,posted_on) VALUES (?,?,?,?,?)').run(label, category, kind, cents, postedOn);
    res.status(201).json({ id: saved.lastInsertRowid });
  });
  app.delete('/api/entries/:id', (req, res) => {
    const result = db.prepare('DELETE FROM entries WHERE id=?').run(z.coerce.number().int().positive().parse(req.params.id));
    if (!result.changes) return res.status(404).json({ error: 'Entry not found.' });
    res.json({ removed: true });
  });
  app.post('/api/demo', (_req, res) => {
    db.exec(`INSERT OR IGNORE INTO entries(label,category,kind,cents,posted_on,demo_key) VALUES
      ('Sample freelance income','Work','income',95000,date('now'),'income:'||strftime('%Y-%m','now')),
      ('Sample groceries','Food','expense',8425,date('now'),'food:'||strftime('%Y-%m','now'))`);
    res.json({ loaded: true });
  });
});
