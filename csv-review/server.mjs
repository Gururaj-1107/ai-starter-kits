import { z } from 'zod';
import { InvalidInput, serveLocal } from '../local-workspace/server.mjs';
import { parseCSV, reviewRows, stringifyCSV } from './csv.mjs';

serveLocal('csv-review', new URL('./migrations/001-review.sql', import.meta.url), (app, db) => {
  function read() {
    const data = db.prepare('SELECT headers,rows,revision FROM dataset WHERE id=1').get();
    return data ? { headers: JSON.parse(data.headers), rows: JSON.parse(data.rows), revision: data.revision }
      : { headers: [], rows: [], revision: 0 };
  }
  const response = ({ headers, rows, revision }) => ({ headers, rows: reviewRows(rows), revision });
  app.get('/api/dataset', (_req, res) => res.json(response(read())));
  app.put('/api/dataset', (req, res) => {
    const { csv } = z.strictObject({ csv: z.string().min(1).max(262144) }).parse(req.body);
    if (Buffer.byteLength(csv) > 262144 || csv.includes('\0')) throw new InvalidInput('Use a UTF-8 CSV of 256 KiB or less.');
    const data = parseCSV(csv);
    const { revision } = db.prepare(`INSERT INTO dataset VALUES (1,?,?,1)
      ON CONFLICT(id) DO UPDATE SET headers=excluded.headers,rows=excluded.rows,revision=dataset.revision+1
      RETURNING revision`).get(JSON.stringify(data.headers), JSON.stringify(data.rows));
    res.json(response({ ...data, revision }));
  });
  app.patch('/api/rows/:index', (req, res) => {
    const index = z.coerce.number().int().min(0).parse(req.params.index);
    const { cells, revision } = z.strictObject({
      cells: z.array(z.string().max(500).refine((cell) => !cell.includes('\0'))).max(24).nullable(),
      revision: z.number().int().positive(),
    }).parse(req.body);
    const conflict = () => res.status(409).json({ error: 'The dataset changed. Refresh it before editing rows.' });
    const data = read();
    if (data.revision !== revision) return conflict();
    if (!data.rows[index]) return res.status(404).json({ error: 'Row not found.' });
    if (cells && cells.length !== data.headers.length) throw new InvalidInput('Keep the original column count.');
    if (cells) data.rows[index] = cells;
    else data.rows.splice(index, 1);
    const updated = db.prepare('UPDATE dataset SET rows=?,revision=revision+1 WHERE id=1 AND revision=? RETURNING revision')
      .get(JSON.stringify(data.rows), revision);
    if (!updated) return conflict();
    res.json(response({ ...data, revision: updated.revision }));
  });
  app.get('/api/export', (_req, res) => {
    const { headers, rows } = read();
    if (!headers.length || reviewRows(rows).some(({ missing, duplicate }) => missing || duplicate)) {
      return res.status(409).json({ error: 'Resolve missing values and duplicates before exporting.' });
    }
    res.type('text/csv').attachment('cleaned.csv').send(stringifyCSV([headers, ...rows]));
  });
}, '1600kb');
