import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const link = z.string().trim().max(500).refine((value) => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
});
function publicRoutes(app,db) {
  app.get('/api/public/resources',async (_req,res) => {
    const {rows} = await db.query("SELECT id,title,summary,url FROM resources WHERE status='published' ORDER BY created_at DESC,id");
    res.json(rows);
  });
}
await serve('resource-directory','resource-directory/migrations/001-resources.sql',(app,db) => {
  app.get('/api/resources',async (_req,res) => {
    const user = res.locals.user;
    const {rows} = await db.query(`SELECT id,title,summary,url,status FROM resources
      WHERE owner_id=$1 OR ($2 AND status='pending') ORDER BY created_at DESC,id`,[user.id,user.role==='moderator']);
    res.json(rows);
  });
  app.post('/api/resources',async (req,res) => {
    requireRole(res.locals.user,'contributor');
    const {title,summary,url} = input(z.strictObject({title:z.string().trim().min(1).max(100),
      summary:z.string().trim().min(1).max(1600),url:link}), req.body);
    const {rows:[saved]} = await db.query('INSERT INTO resources(owner_id,title,summary,url) VALUES($1,$2,$3,$4) RETURNING id',
      [res.locals.user.id,title,summary,url]);
    res.status(201).json(saved);
  });
  app.post('/api/resources/:id/review',async (req,res) => {
    requireRole(res.locals.user,'moderator');
    const {status} = input(z.strictObject({status:z.enum(['published','rejected'])}),req.body);
    const result = await db.query("UPDATE resources SET status=$1 WHERE id=$2 AND owner_id<>$3 AND status='pending'",
      [status,input(z.uuid(),req.params.id),res.locals.user.id]);
    if (!result.rowCount) throw new Failure(409,'This resource is unavailable for review.');
    res.json({status});
  });
}, {defaultRole:'contributor',publicRoutes,bodyLimit:'24kb'});
