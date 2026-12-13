import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { z } from 'zod';

const mode = z.enum(['local', 'authenticated']).parse(
  process.env.TRACKER_MODE ?? (process.argv.includes('--authenticated') ? 'authenticated' : 'local'),
);
const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
if (mode === 'local' && host !== '127.0.0.1') {
  throw new Error('The local tracker must bind to 127.0.0.1.');
}
const publicUrl = new URL(process.env.BETTER_AUTH_URL ?? `http://127.0.0.1:${port}`);
if (!['http:', 'https:'].includes(publicUrl.protocol) || (mode === 'local' && publicUrl.hostname !== '127.0.0.1')) {
  throw new Error('Configure an HTTP(S) origin. Local mode uses 127.0.0.1.');
}
const origin = publicUrl.origin;
const secret = mode === 'authenticated' ? process.env.BETTER_AUTH_SECRET : undefined;
if (mode === 'authenticated' && (!secret || secret.length < 32)) {
  throw new Error('Authenticated mode requires a random BETTER_AUTH_SECRET of at least 32 characters.');
}

const filename = resolve(process.env.DATABASE_PATH ?? 'data/tracker.sqlite');
mkdirSync(dirname(filename), { recursive: true });
const database = new DatabaseSync(filename);
const version = database.prepare('PRAGMA user_version').get().user_version;
if (version > 1) throw new Error('The tracker database was created by a newer version.');
if (version === 0) {
  database.exec(readFileSync(new URL('./migrations/001-tasks.sql', import.meta.url), 'utf8'));
}
const auth = secret ? await (await import('../auth/session.mjs')).createSessionAuth(database, secret, origin) : undefined;

const app = express();
app.disable('x-powered-by');
app.use('/api', (request, response, next) => {
  response.set('Cache-Control', 'no-store');
  if (request.get('host') !== publicUrl.host) {
    return response.status(403).json({ error: 'Request host is not allowed.' });
  }
  if (!['GET', 'HEAD'].includes(request.method) && request.get('origin') !== origin) {
    return response.status(403).json({ error: 'Request origin is not allowed.' });
  }
  next();
});
if (auth) app.all('/api/auth/*splat', auth.handler);
app.use('/api', express.json({ limit: '8kb' }));
app.get('/api/health', (_request, response) => response.json({ mode }));

app.use('/api/tasks', async (request, response, next) => {
  if (!auth) {
    response.locals.owner = 'local';
    return next();
  }
  const session = await auth.session(request.headers);
  if (!session) return response.status(401).json({ error: 'Sign in to access tasks.' });
  response.locals.owner = session.user.id;
  next();
});

const title = z.string().trim().min(1).max(160);
const createTask = z.strictObject({ title });
const changeTask = z.strictObject({ title: title.optional(), completed: z.boolean().optional() })
  .refine((task) => task.title !== undefined || task.completed !== undefined);
const list = database.prepare('SELECT id, title, completed FROM tasks WHERE owner = ? ORDER BY rowid');
const find = database.prepare('SELECT id, title, completed FROM tasks WHERE id = ? AND owner = ?');
const insert = database.prepare('INSERT INTO tasks (id, owner, title) VALUES (?, ?, ?)');
const update = database.prepare('UPDATE tasks SET title = ?, completed = ? WHERE id = ? AND owner = ?');
const remove = database.prepare('DELETE FROM tasks WHERE id = ? AND owner = ?');
const serialize = ({ id, title, completed }) => ({ id, title, completed: Boolean(completed) });

app.get('/api/tasks', (_request, response) => {
  response.json(list.all(response.locals.owner).map(serialize));
});
app.post('/api/tasks', (request, response) => {
  const parsed = createTask.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: 'Enter a task title of 1–160 characters.' });
  const id = randomUUID();
  insert.run(id, response.locals.owner, parsed.data.title);
  response.status(201).json({ id, title: parsed.data.title, completed: false });
});
app.patch('/api/tasks/:id', (request, response) => {
  const parsed = changeTask.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: 'Send a valid title or completion status.' });
  const owner = response.locals.owner;
  const task = find.get(request.params.id, owner);
  if (!task) return response.status(404).json({ error: 'Task not found.' });
  const next = { ...serialize(task), ...parsed.data };
  update.run(next.title, Number(next.completed), next.id, owner);
  response.json(next);
});
app.delete('/api/tasks/:id', (request, response) => {
  const { changes } = remove.run(request.params.id, response.locals.owner);
  if (!changes) return response.status(404).json({ error: 'Task not found.' });
  response.status(204).end();
});

  // feature registrations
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

app.listen(port, host, () => console.log(`Tracker listening on ${host}:${port} (${mode})`));
