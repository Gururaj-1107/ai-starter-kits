import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const id = z.uuid();
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);
const fields = { title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(7000) };
const revision = z.number().int().min(1).max(2147483646);

function publicRoutes(app, db) {
  app.get('/api/public/articles/:slug', async (req, res) => {
    const { rows: [item] } = await db.query(`SELECT slug,public_title AS title,public_body AS body,public_revision AS revision
      FROM articles WHERE slug=$1 AND public_revision IS NOT NULL`, [input(slug, req.params.slug)]);
    if (!item) throw new Failure(404, 'Published article not found.');
    res.json(item);
  });
}

await serve('publishing-desk', 'publishing-desk/migrations/001-publishing.sql', (app, db) => {
  app.get('/api/articles', async (_req, res) => {
    const { id: user, role } = res.locals.user;
    const { rows } = await db.query(`SELECT id,slug,title,body,revision,state,public_revision AS "publicRevision" FROM articles
      WHERE author_id=$1 OR ($2 AND state IN ('review','approved','published')) ORDER BY updated_at DESC,id`, [user, role === 'publisher']);
    res.json(rows);
  });
  app.post('/api/articles', async (req, res) => {
    requireRole(res.locals.user, 'author');
    const item = input(z.strictObject({ slug, ...fields }), req.body);
    const { rows: [saved] } = await db.query('INSERT INTO articles(author_id,slug,title,body) VALUES ($1,$2,$3,$4) RETURNING id,revision',
      [res.locals.user.id, item.slug, item.title, item.body]);
    res.status(201).json(saved);
  });
  app.patch('/api/articles/:id', async (req, res) => {
    requireRole(res.locals.user, 'author');
    const item = input(z.strictObject({ ...fields, revision }), req.body);
    const { rowCount } = await db.query(`UPDATE articles SET title=$1,body=$2,revision=revision+1,state='draft',updated_at=now()
      WHERE id=$3 AND author_id=$4 AND revision=$5 AND state IN ('draft','published')`,
    [item.title, item.body, input(id, req.params.id), res.locals.user.id, item.revision]);
    if (!rowCount) throw new Failure(409, 'Draft changed or is unavailable. Refresh before editing.');
    res.json({ saved: true });
  });
  app.post('/api/articles/:id/transition', async (req, res) => {
    const { action, revision: expected } = input(z.strictObject({ action: z.enum(['submit','approve','return','publish']), revision }), req.body);
    const { id: user, role } = res.locals.user;
    const submitting = action === 'submit';
    requireRole({ role }, submitting ? 'author' : 'publisher');
    const [before, after] = { submit: ['draft','review'], approve: ['review','approved'], return: ['review','draft'], publish: ['approved','published'] }[action];
    const { rowCount } = await db.query(`UPDATE articles SET state=$1,updated_at=now()
      ${action === 'publish' ? ',public_title=title,public_body=body,public_revision=revision' : ''}
      WHERE id=$2 AND state=$3 AND revision=$4 AND (author_id=$5)=$6`, [after, input(id, req.params.id), before, expected, user, submitting]);
    if (!rowCount) throw new Failure(409, 'This revision is unavailable for that action.');
    res.json({ state: after });
  });
}, { bodyLimit: '48kb', defaultRole: 'author', publicRoutes });
