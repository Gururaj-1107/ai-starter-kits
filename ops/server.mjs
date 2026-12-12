import express from 'express';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import { createSessionAuth } from '../auth/session.mjs';
import { migrate, openPool, roles } from './database.mjs';

export class Failure extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function input(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Failure(400, 'Invalid request. Check the required fields.');
  return result.data;
}

export function requireRole(user, ...allowed) {
  if (!allowed.includes(user.role)) throw new Failure(403, 'Your role cannot perform this action.');
}

export async function serve(kind, migration, register, { bodyLimit = '8kb', defaultRole = null, publicRoutes } = {}) {
  const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
  const site = new URL(process.env.BETTER_AUTH_URL ?? `http://127.0.0.1:${port}`);
  if (!['http:', 'https:'].includes(site.protocol)) throw new Error('Configure an HTTP(S) origin.');
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('Set a random BETTER_AUTH_SECRET of at least 32 characters.');
  const pool = openPool();
  await migrate(pool, kind, migration);
  const auth = await createSessionAuth(pool, secret, site.origin);
  const requiresRole = roles[kind].length > 0;
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.get('host') !== site.host || (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== site.origin)) {
      return res.status(403).json({ error: 'Request origin is not allowed.' });
    }
    next();
  });
  app.get('/api/health', (_req, res) => res.json({ ready: true }));
  app.all('/api/auth/*splat', auth.handler);
  publicRoutes?.(app, pool);
  app.use('/api', async (req, res, next) => {
    const session = await auth.session(req.headers);
    if (!session) return res.status(401).json({ error: 'Sign in to continue.' });
    const { rows: [access] } = requiresRole ? await pool.query('SELECT role FROM staff_roles WHERE user_id = $1', [session.user.id])
      : { rows: [{ role: 'member' }] };
    res.locals.user = { id: session.user.id, email: session.user.email, role: access?.role ?? defaultRole,
      ...(!requiresRole && { name: session.user.name }) };
    next();
  });
  app.get('/api/me', (_req, res) => res.json(res.locals.user));
  app.use('/api', express.json({ limit: bodyLimit }), (_req, res, next) => {
    if (!res.locals.user.role) return res.status(403).json({ error: 'Ask the operator to assign a role for your account ID.' });
    next();
  });
  await register(app, pool, auth);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof Failure) return res.status(error.status).json({ error: error.message });
    if (error.status === 400 || error.status === 413) return res.status(error.status).json({ error: 'Invalid request body.' });
    if (error.code === '23505') return res.status(409).json({ error: 'An entry with that identifier already exists.' });
    console.error(JSON.stringify({ event: 'ops_request_failed', code: error.code ?? 'unknown' }));
    res.status(500).json({ error: 'Unexpected server error.' });
  });
  app.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`${kind} listening on port ${port}`));
}
