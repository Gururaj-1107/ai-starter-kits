import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const text = z.string().trim().min(1).max(1200);
const draftInput = z.strictObject({ title: text.max(120), locale: z.enum(['de', 'es', 'fr', 'ja']), source: text, draft: text });
const revision = z.int().min(1).max(2147483646);
const editInput = z.strictObject({ draft: text, revision });
const reviewInput = z.strictObject({ outcome: z.enum(['approved', 'changes_requested']), note: text.max(500), revision });
const columns = `id, author_id AS "authorId", title, source, locale, draft, revision, status, updated_at AS "updatedAt"`;

await serve('translation-review', fileURLToPath(new URL('migrations/001-translation-review.sql', import.meta.url)), (app, pool) => {
  app.get('/api/translations', async (_req, res) => {
    const user = res.locals.user;
    requireRole(user, 'contributor', 'reviewer');
    const { rows } = await pool.query(`SELECT ${columns},
      (SELECT coalesce(jsonb_agg(review ORDER BY review.revision DESC), '[]'::jsonb)
       FROM (SELECT revision, outcome, note FROM translation_reviews WHERE translation_id = translations.id) review) AS reviews
      FROM translations WHERE ($1 = 'reviewer' OR author_id = $2)
      ORDER BY status <> 'pending', updated_at DESC, id`, [user.role, user.id]);
    res.json(rows);
  });
  app.post('/api/translations', async (req, res) => {
    requireRole(res.locals.user, 'contributor');
    const { title, source, locale, draft } = input(draftInput, req.body);
    const { rows: [saved] } = await pool.query(`INSERT INTO translations(author_id, title, source, locale, draft)
      VALUES ($1, $2, $3, $4, $5) RETURNING ${columns}`, [res.locals.user.id, title, source, locale, draft]);
    res.status(201).json(saved);
  });
  app.post('/api/translations/:id/revise', async (req, res) => {
    requireRole(res.locals.user, 'contributor');
    const id = input(z.uuid(), req.params.id);
    const { draft, revision } = input(editInput, req.body);
    const { rows: [saved] } = await pool.query(`UPDATE translations SET draft = $3, revision = revision + 1,
      status = 'pending', updated_at = now() WHERE id = $1 AND author_id = $2 AND revision = $4 AND status = 'changes_requested'
      RETURNING ${columns}`, [id, res.locals.user.id, draft, revision]);
    if (!saved) throw new Failure(409, 'This draft cannot be revised. Open the latest revision after a reviewer requests changes.');
    res.json(saved);
  });
  app.post('/api/translations/:id/review', async (req, res) => {
    requireRole(res.locals.user, 'reviewer');
    const id = input(z.uuid(), req.params.id);
    const { outcome, note, revision } = input(reviewInput, req.body);
    const reviewer = res.locals.user.id;
    const saved = await transaction(pool, async (client) => {
      const { rows: [translation] } = await client.query(`UPDATE translations SET status = $3, updated_at = now()
        WHERE id = $1 AND revision = $2 AND status = 'pending' AND author_id <> $4 RETURNING ${columns}`,
      [id, revision, outcome, reviewer]);
      if (!translation) throw new Failure(409, 'This revision cannot be reviewed. Refresh the queue and select a pending draft from another contributor.');
      await client.query(`INSERT INTO translation_reviews(translation_id, revision, reviewer_id, outcome, note)
        VALUES ($1, $2, $3, $4, $5)`, [id, revision, reviewer, outcome, note]);
      return translation;
    });
    res.json(saved);
  });
});
