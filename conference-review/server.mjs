import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const id = z.uuid();
await serve('conference-review', 'conference-review/migrations/001-proposals.sql', (app, db) => {
  app.get('/api/proposals', async (_req, res) => {
    const { id: account, role } = res.locals.user;
    if (role === 'reviewer') {
      const { rows } = await db.query(`SELECT p.id,p.title,p.abstract,r.score,r.feedback FROM proposal_reviews r
        JOIN proposals p ON p.id=r.proposal_id WHERE r.reviewer_id=$1 ORDER BY p.created_at DESC,p.id`, [account]);
      return res.json(rows);
    }
    if (role === 'chair') {
      const { rows } = await db.query(`SELECT p.id,p.title,p.abstract,u.email AS "authorEmail",
        (SELECT count(*)::int FROM proposal_reviews r WHERE r.proposal_id=p.id) AS assigned,
        (SELECT count(*)::int FROM proposal_reviews r WHERE r.proposal_id=p.id AND r.reviewed_at IS NOT NULL) AS reviewed
        FROM proposals p JOIN "user" u ON u.id=p.author_id ORDER BY p.created_at DESC,p.id`);
      return res.json(rows);
    }
    const { rows } = await db.query('SELECT id,title,abstract FROM proposals WHERE author_id=$1 ORDER BY created_at DESC,id', [account]);
    res.json(rows);
  });
  app.post('/api/proposals', async (req, res) => {
    requireRole(res.locals.user, 'author');
    const { title, abstract } = input(z.strictObject({ title: z.string().trim().min(1).max(150),
      abstract: z.string().trim().min(1).max(4000) }), req.body);
    const { rows: [saved] } = await db.query('INSERT INTO proposals(author_id,title,abstract) VALUES ($1,$2,$3) RETURNING id',
      [res.locals.user.id,title,abstract]);
    res.status(201).json(saved);
  });
  app.post('/api/proposals/:id/assign', async (req, res) => {
    requireRole(res.locals.user, 'chair');
    const proposal = input(id, req.params.id);
    const { reviewer } = input(z.strictObject({ reviewer: z.string().trim().min(1).max(150) }), req.body);
    const result = await db.query(`INSERT INTO proposal_reviews(proposal_id,reviewer_id)
      SELECT p.id,s.user_id FROM proposals p JOIN staff_roles s ON s.user_id=$2 AND s.role='reviewer'
      WHERE p.id=$1 AND p.author_id<>s.user_id ON CONFLICT DO NOTHING`, [proposal,reviewer]);
    if (!result.rowCount) throw new Failure(409, 'Choose an eligible reviewer who does not already have this proposal.');
    res.status(201).json({ assigned: true });
  });
  app.post('/api/proposals/:id/review', async (req, res) => {
    requireRole(res.locals.user, 'reviewer');
    const { score, feedback } = input(z.strictObject({ score: z.number().int().min(1).max(5),
      feedback: z.string().trim().min(1).max(2000) }), req.body);
    const result = await db.query(`UPDATE proposal_reviews SET score=$1,feedback=$2,reviewed_at=now()
      WHERE proposal_id=$3 AND reviewer_id=$4 AND reviewed_at IS NULL`, [score,feedback,input(id,req.params.id),res.locals.user.id]);
    if (!result.rowCount) throw new Failure(409, 'This assignment is unavailable or already reviewed.');
    res.json({ reviewed: true });
  });
}, { defaultRole: 'author', bodyLimit: '32kb' });
