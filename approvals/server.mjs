import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { z } from 'zod';
import { createSessionAuth } from '../auth/session.mjs';
import { openApprovalDatabase } from './database.mjs';

const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
const publicUrl = new URL(process.env.BETTER_AUTH_URL ?? `http://127.0.0.1:${port}`);
if (!['http:', 'https:'].includes(publicUrl.protocol)) throw new Error('Configure an HTTP(S) origin.');
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) throw new Error('Set a random BETTER_AUTH_SECRET of at least 32 characters.');

const db = openApprovalDatabase();
const auth = await createSessionAuth(db, secret, publicUrl.origin);
const isReviewer = db.prepare('SELECT 1 FROM reviewers WHERE user_id = ?');
const fields = 'id, title, details, status, created_at AS createdAt, decided_at AS decidedAt';
const mine = db.prepare(`SELECT ${fields} FROM approval_requests WHERE requester_id = ? ORDER BY created_at DESC, id`);
const queue = db.prepare(`SELECT ${fields} FROM approval_requests WHERE status = 'pending' AND requester_id <> ? ORDER BY created_at, id`);
const create = db.prepare(`INSERT INTO approval_requests (id, requester_id, title, details, created_at) VALUES (?, ?, ?, ?, ?) RETURNING ${fields}`);
const decide = db.prepare(`UPDATE approval_requests SET status = ?, decided_by = ?, decided_at = ?
  WHERE id = ? AND status = 'pending' AND requester_id <> ?
    AND EXISTS (SELECT 1 FROM reviewers WHERE user_id = ?) RETURNING ${fields}`);
const find = db.prepare('SELECT requester_id FROM approval_requests WHERE id = ?');
const submission = z.strictObject({ title: z.string().trim().min(1).max(140), details: z.string().trim().min(1).max(2000) });
const decision = z.strictObject({ status: z.enum(['approved', 'rejected']) });

const app = express();
app.disable('x-powered-by');
app.use('/api', (request, response, next) => {
  response.set('Cache-Control', 'no-store');
  if (request.get('host') !== publicUrl.host) return response.status(403).json({ error: 'Request host is not allowed.' });
  if (!['GET', 'HEAD'].includes(request.method) && request.get('origin') !== publicUrl.origin) {
    return response.status(403).json({ error: 'Request origin is not allowed.' });
  }
  next();
});
app.all('/api/auth/*splat', auth.handler);
app.get('/api/health', (_request, response) => response.json({ ready: true }));
app.use('/api', async (request, response, next) => {
  const session = await auth.session(request.headers);
  if (!session) return response.status(401).json({ error: 'Sign in to continue.' });
  const { id, email } = session.user;
  response.locals.user = { id, email, reviewer: Boolean(isReviewer.get(id)) };
  next();
});
app.use('/api', express.json({ limit: '16kb' }));
app.get('/api/me', (_request, response) => response.json(response.locals.user));
app.get('/api/requests', (_request, response) => response.json(mine.all(response.locals.user.id)));
app.post('/api/requests', (request, response) => {
  const body = submission.safeParse(request.body);
  if (!body.success) return response.status(400).json({ error: 'Enter a title of up to 140 characters and details of up to 2,000 characters.' });
  const { title, details } = body.data;
  response.status(201).json(create.get(randomUUID(), response.locals.user.id, title, details, new Date().toISOString()));
});
app.use('/api/reviews', (_request, response, next) => {
  if (!response.locals.user.reviewer) return response.status(403).json({ error: 'Reviewer access is required.' });
  next();
});
app.get('/api/reviews', (_request, response) => response.json(queue.all(response.locals.user.id)));
app.post('/api/reviews/:id', (request, response) => {
  const body = decision.safeParse(request.body);
  if (!body.success) return response.status(400).json({ error: 'Choose approved or rejected.' });
  const { id } = response.locals.user;
  const result = decide.get(body.data.status, id, new Date().toISOString(), request.params.id, id, id);
  if (result) return response.json(result);
  const target = find.get(request.params.id);
  if (!target) return response.status(404).json({ error: 'Request not found.' });
  if (target.requester_id === id) return response.status(403).json({ error: 'You cannot review your own request.' });
  response.status(409).json({ error: 'This request can no longer be reviewed.' });
});
app.use('/api', (_request, response) => response.status(404).json({ error: 'Route not found.' }));
app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.status === 400 || error.status === 413) return response.status(error.status).json({ error: 'Invalid request body.' });
  console.error(error);
  response.status(500).json({ error: 'Unexpected server error.' });
});
app.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`Approval Requests listening on port ${port}`));
