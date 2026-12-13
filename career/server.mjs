import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';
const text=z.string().trim().min(1).max(120);
const id=z.coerce.number().int().positive();
serveLocal('career',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
 app.get('/api/career',(_,res)=>res.json({
  jobs:db.prepare("SELECT *,followup<date('now') AS overdue FROM jobs ORDER BY followup").all(),
  goals:db.prepare('SELECT * FROM goals ORDER BY done,id').all()
 }));
 app.post('/api/jobs',(req,res)=>{
  const row=z.strictObject({company:text,title:text,followup:z.iso.date()}).parse(req.body);
  res.json({id:db.prepare('INSERT INTO jobs(company,title,followup) VALUES (?,?,?)').run(row.company,row.title,row.followup).lastInsertRowid});
 });
 app.post('/api/interviews',(req,res)=>{
  const row=z.strictObject({job:id,interview:z.iso.date(),followup:z.iso.date()}).parse(req.body);
  if(row.interview>row.followup||!db.prepare('UPDATE jobs SET interview=?,followup=? WHERE id=?').run(row.interview,row.followup,row.job).changes)throw new InvalidInput('Choose an application and a follow-up on or after the interview.');
  res.json({ok:true});
 });
 app.post('/api/goals',(req,res)=>{
  const row=z.strictObject({job:id,kind:z.enum(['Skill gap','Portfolio']),title:text}).parse(req.body);
  if(!db.prepare('SELECT id FROM jobs WHERE id=?').get(row.job))throw new InvalidInput('Choose an application.');
  res.json({id:db.prepare('INSERT INTO goals(job,kind,title) VALUES (?,?,?)').run(row.job,row.kind,row.title).lastInsertRowid});
 });
 app.post('/api/complete',(req,res)=>{
  if(!db.prepare('UPDATE goals SET done=1 WHERE id=? AND done=0').run(id.parse(req.body?.id)).changes)throw new InvalidInput('Choose an unfinished milestone.');
  res.json({ok:true});
 });
 app.post('/api/demo',(_,res)=>{
  if(!db.prepare('SELECT 1 FROM jobs LIMIT 1').get()){
   const job=db.prepare("INSERT INTO jobs(company,title,followup) VALUES ('North Lake','Developer',date('now','+3 days'))").run().lastInsertRowid;
   db.prepare("INSERT INTO goals(job,kind,title) VALUES (?,'Portfolio','Publish case study')").run(job);
  }
  res.json({ok:true});
 });
});
