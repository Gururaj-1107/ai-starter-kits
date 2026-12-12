import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(120);
const id=z.coerce.number().int().positive();
serveLocal('hackathon-team',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  // feature registrations
  app.get('/api/board',(_req,res)=>res.json({
    teams:db.prepare('SELECT * FROM teams').all(),
    people:db.prepare('SELECT * FROM people').all(),
    goals:db.prepare('SELECT * FROM goals').all()
  }));
  function team(value){
    const row=db.prepare('SELECT id FROM teams WHERE id=?').get(id.parse(value));
    if(!row) throw new InvalidInput('Select a team.');
    return row.id;
  }
  app.post('/api/teams',(req,res)=>{
    const result=db.prepare('INSERT OR IGNORE INTO teams(name) VALUES(?)').run(text.parse(req.body?.name));
    if(!result.changes) throw new InvalidInput('Team already exists.');
    res.json({id:result.lastInsertRowid});
  });
  app.post('/api/people',(req,res)=>{
    const {name,skills}=z.object({name:text,skills:text}).parse(req.body);
    res.json({id:db.prepare('INSERT INTO people(name,skills) VALUES(?,?)').run(name,skills).lastInsertRowid});
  });
  app.post('/api/assign',(req,res)=>{
    const {person,role,team:target}=z.object({person:id,role:text,team:id}).parse(req.body);
    if(!db.prepare('UPDATE people SET team=?,role=? WHERE id=?').run(team(target),role,person).changes)
      throw new InvalidInput('Choose a participant.');
    res.json({ok:true});
  });
  app.post('/api/goals',(req,res)=>{
    const {team:target,title}=z.object({team:id,title:text}).parse(req.body);
    res.json({id:db.prepare('INSERT INTO goals(team,title) VALUES(?,?)').run(team(target),title).lastInsertRowid});
  });
  app.post('/api/complete',(req,res)=>{
    if(!db.prepare('UPDATE goals SET done=1 WHERE id=? AND done=0').run(id.parse(req.body?.id)).changes)
      throw new InvalidInput('No open milestone found.');
    res.json({ok:true});
  });
  app.post('/api/demo',(_req,res)=>{
    db.exec(`INSERT OR IGNORE INTO teams(name) VALUES('Sample Orbit');
      INSERT INTO people(name,skills) SELECT 'Sample Ari','React, design' WHERE NOT EXISTS(SELECT 1 FROM people WHERE name='Sample Ari');`);
    res.json({ok:true});
  });
});
