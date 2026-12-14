import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(120);
const id=z.coerce.number().int().positive();
serveLocal('joblog',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  app.get('/api/joblog',(_,res)=>res.json({
    jobs:db.prepare(`SELECT *,stage IN ('Offer','Rejected') AS closed,followup<=date('now') AS due
      FROM jobs ORDER BY closed,followup`).all(),
    events:db.prepare('SELECT * FROM events ORDER BY id DESC').all()
  }));
  app.post('/api/jobs',(req,res)=>{
    const row=z.strictObject({title:text,company:text,followup:z.iso.date()}).parse(req.body);
    const saved=db.prepare('INSERT INTO jobs(title,company,followup) VALUES (?,?,?)').run(row.title,row.company,row.followup);
    res.json({id:saved.lastInsertRowid});
  });
  app.post('/api/events',(req,res)=>{
    const row=z.strictObject({id,stage:z.enum(['Interview','Offer','Rejected']),day:z.iso.date(),followup:z.iso.date()}).parse(req.body);
    if(row.day>row.followup)throw new InvalidInput('Follow-up must be on or after the event.');
    db.exec('BEGIN');
    try{
      const saved=db.prepare("UPDATE jobs SET stage=?,followup=? WHERE id=? AND stage IN ('Applied','Interview')").run(row.stage,row.followup,row.id);
      if(!saved.changes)throw new InvalidInput('Choose an active application.');
      db.prepare('INSERT INTO events(job,stage,day) VALUES (?,?,?)').run(row.id,row.stage,row.day);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    res.json({ok:true});
  });
  app.post('/api/demo',(_,res)=>{
    if(!db.prepare('SELECT 1 FROM jobs LIMIT 1').get()){
      db.prepare("INSERT INTO jobs(title,company,followup) VALUES ('Designer','River House',date('now','+2 days'))").run();
    }
    res.json({ok:true});
  });
});
