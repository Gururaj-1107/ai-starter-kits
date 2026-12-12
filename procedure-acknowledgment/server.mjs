import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const id = z.uuid();
const revision = z.number().int().positive().max(2147483646);
const fields = { title: z.string().trim().min(1).max(140), body: z.string().trim().min(1).max(6000) };
await serve('procedure-acknowledgment','procedure-acknowledgment/migrations/001-procedures.sql',(app, db) => {
  app.get('/api/procedures', async (_req,res) => {
    const { rows } = await db.query(`SELECT v.procedure_id AS id,v.revision,v.title,v.body,a.acknowledged_at AS "acknowledgedAt"
      FROM procedures p JOIN procedure_versions v ON (v.procedure_id,v.revision)=(p.id,p.current_revision)
      LEFT JOIN acknowledgments a ON (a.procedure_id,a.revision)=(v.procedure_id,v.revision) AND a.user_id=$1
      ORDER BY v.published_at DESC,v.procedure_id`,[res.locals.user.id]);
    res.json(rows);
  });
  app.post('/api/procedures', async (req,res) => {
    requireRole(res.locals.user,'coordinator');
    const { title,body } = input(z.strictObject(fields),req.body);
    const { rows: [saved] } = await db.query(`WITH created AS (INSERT INTO procedures DEFAULT VALUES RETURNING id,current_revision)
      INSERT INTO procedure_versions(procedure_id,revision,title,body) SELECT id,current_revision,$1,$2 FROM created
      RETURNING procedure_id AS id,revision`,[title,body]);
    res.status(201).json(saved);
  });
  app.post('/api/procedures/:id/revisions', async (req,res) => {
    requireRole(res.locals.user,'coordinator');
    const { title,body,expected } = input(z.strictObject({ ...fields, expected:revision }),req.body);
    const { rows: [saved] } = await db.query(`WITH advanced AS (UPDATE procedures SET current_revision=current_revision+1
      WHERE id=$1 AND current_revision=$2 RETURNING id,current_revision)
      INSERT INTO procedure_versions(procedure_id,revision,title,body) SELECT id,current_revision,$3,$4 FROM advanced
      RETURNING procedure_id AS id,revision`,[input(id,req.params.id),expected,title,body]);
    if (!saved) throw new Failure(409,'The procedure has changed. Refresh before publishing.');
    res.status(201).json(saved);
  });
  app.post('/api/procedures/:id/acknowledge', async (req,res) => {
    requireRole(res.locals.user,'member');
    const { revision: expected } = input(z.strictObject({revision}),req.body);
    const result = await db.query(`WITH latest AS (SELECT id,current_revision FROM procedures
      WHERE id=$1 AND current_revision=$2 FOR UPDATE)
      INSERT INTO acknowledgments(procedure_id,revision,user_id) SELECT id,current_revision,$3 FROM latest
      ON CONFLICT DO NOTHING`,[input(id,req.params.id),expected,res.locals.user.id]);
    if (!result.rowCount) throw new Failure(409,'This revision is already acknowledged or has been superseded.');
    res.status(201).json({acknowledged:true});
  });
  app.get('/api/procedures/:id/coverage', async (req,res) => {
    requireRole(res.locals.user,'coordinator');
    const { rows } = await db.query(`SELECT u.email,p.current_revision AS revision,a.acknowledged_at AS "acknowledgedAt"
      FROM procedures p CROSS JOIN "user" u LEFT JOIN staff_roles s ON s.user_id=u.id
      LEFT JOIN acknowledgments a ON a.user_id=u.id AND (a.procedure_id,a.revision)=(p.id,p.current_revision)
      WHERE p.id=$1 AND coalesce(s.role,'member')='member' ORDER BY a.acknowledged_at NULLS FIRST,u.email`,[input(id,req.params.id)]);
    res.json(rows);
  });
}, {defaultRole:'member',bodyLimit:'40kb'});
