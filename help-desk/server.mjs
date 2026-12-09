import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { z } from 'zod';

const chatbot = process.argv.includes('--chatbot') || process.env.HELP_DESK_CHATBOT === '1';
const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
const filename = resolve(process.env.DATABASE_PATH ?? 'data/help-desk.sqlite');
mkdirSync(dirname(filename), { recursive: true });
const database = new DatabaseSync(filename);
const version = database.prepare('PRAGMA user_version').get().user_version;
if (version > 1) throw new Error('This database belongs to a newer help desk version.');
if (version === 0) {
  database.exec(readFileSync(new URL('./migrations/001-articles.sql', import.meta.url), 'utf8'));
}

const articles = database.prepare('SELECT id, title, body FROM articles ORDER BY id').all();
const stopWords = new Set('a am an are can do does how i in is it me my of on the to what when where which with you'.split(' '));
const words = (text) => (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter((word) => word.length > 1 && !stopWords.has(word));
const index = articles.map((article) => ({
  article,
  title: new Set(words(article.title)),
  body: new Set(words(article.body)),
}));

const app = express();
app.disable('x-powered-by');
app.get('/api/health', (_request, response) => response.json({ chatbot }));
app.get('/api/articles', (request, response) => {
  const query = z.string().trim().max(160).optional().safeParse(request.query.q);
  if (!query.success) return response.status(400).json({ error: 'Enter a search of up to 160 characters.' });
  const terms = words(query.data ?? '');
  response.json(index.filter(({ title, body }) => terms.every((term) => title.has(term) || body.has(term)))
    .map(({ article }) => article));
});

if (chatbot) {
  const { createAnswerHandler } = await import('./chatbot.mjs');
  app.post('/api/chat', express.json({ limit: '4kb' }), createAnswerHandler(index, words));
}

app.use('/api', (_request, response) => response.status(404).json({ error: 'Route not found.' }));
app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.status === 400 || error.status === 413) {
    return response.status(error.status).json({ error: 'Invalid request body.' });
  }
  console.error(error);
  response.status(500).json({ error: 'Unexpected server error.' });
});
app.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`Help desk listening on port ${port}`));
