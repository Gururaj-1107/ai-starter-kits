import {z} from 'zod';
import {Failure,input,requireRole,serve} from '../ops/server.mjs';

await serve('feedback-roadmap','feedback-roadmap/migrations/001-init.sql',(app,db)=>{
  app.get('/api/ideas',async(_req,res)=>{
    const {rows}=await db.query(`SELECT r.*,count(v.voter)::int AS votes,bool_or(v.voter=$1) AS voted
      FROM requests r LEFT JOIN votes v ON r.id=v.request GROUP BY r.id ORDER BY r.title`,[res.locals.user.id]);
    res.json(rows);
  });
  app.post('/api/ideas',async(req,res)=>{
    const title=input(z.string().trim().min(3).max(140),req.body?.title).replace(/\s+/g,' ');
    const {rows}=await db.query('INSERT INTO requests(title) VALUES($1) ON CONFLICT DO NOTHING RETURNING id',[title]);
    if(!rows.length) throw new Failure(409,'Already requested. Vote for the existing idea.');
    res.status(201).json(rows[0]);
  });
  app.post('/api/ideas/:id/vote',async(req,res)=>{
    const result=await db.query(`INSERT INTO votes SELECT id,$2 FROM requests WHERE id=$1 AND stage!='shipped'
      ON CONFLICT DO NOTHING`,[input(z.uuid(),req.params.id),res.locals.user.id]);
    if(!result.rowCount) throw new Failure(409,'Already voted or idea closed.');
    res.json({ok:true});
  });
  app.post('/api/ideas/:id/advance',async(req,res)=>{
    requireRole(res.locals.user,'maintainer');
    const stage=input(z.enum(['proposed','planned','building']),req.body?.stage);
    const next={proposed:'planned',planned:'building',building:'shipped'}[stage];
    const result=await db.query('UPDATE requests SET stage=$3 WHERE id=$1 AND stage=$2',[input(z.uuid(),req.params.id),stage,next]);
    if(!result.rowCount) throw new Failure(409,'Stage changed. Refresh the roadmap.');
    res.json({stage:next});
  });
},{defaultRole:'customer'});
