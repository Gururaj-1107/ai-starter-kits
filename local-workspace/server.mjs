import express from 'express';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export class InvalidInput extends Error {}

export function serveLocal(kind, migration, register, bodyLimit = '8kb') {
  const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
  const address = new URL(`http://127.0.0.1:${port}`);
  const filename = resolve(process.env.DATABASE_PATH ?? `data/${kind}.sqlite`);
  mkdirSync(dirname(filename), { recursive: true });
  const database = new DatabaseSync(filename);
  const { user_version: version } = database.prepare('PRAGMA user_version').get();
  if (version > 1) throw new Error('The database was created by a newer version.');
  if (version === 0) database.exec(readFileSync(migration, 'utf8'));
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.get('host') !== address.host || (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== address.origin)) {
      return res.status(403).json({ error: 'Request origin is not allowed.' });
    }
    next();
  }, express.json({ limit: bodyLimit }));
  app.get('/api/health', (_req, res) => res.json({ ready: true }));
  register(app, database);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 413) return res.status(413).json({ error: 'The input exceeds the upload limit.' });
    if (error instanceof InvalidInput || error instanceof z.ZodError || error.status === 400) {
      return res.status(400).json({ error: error instanceof InvalidInput ? error.message : 'Check the required fields.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Unexpected server error.' });
  });
  app.listen(port, '127.0.0.1', () => console.log(`${kind} listening at ${address.origin}`));
}
