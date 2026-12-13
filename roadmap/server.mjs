import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';
serveLocal('roadmap',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  const skills=()=>db.prepare(`SELECT s.*,p.title prerequisite,coalesce(p.mastered,1) unlocked FROM skills s LEFT JOIN skills p ON s.requires=p.id ORDER BY s.id`).all();
  app.get('/api/skills',(_,res)=>res.json(skills()));
  app.post('/api/skills',(req,res)=>{
    const {title,resource,requires}=z.object({title:z.string().trim().min(1).max(100),resource:z.string().trim().min(1).max(300),requires:z.coerce.number().int().optional()}).parse(req.body);
    if(requires&&!skills().some(s=>s.id===requires))throw new InvalidInput('Select an existing skill.');
    const row=db.prepare('INSERT OR IGNORE INTO skills(title,resource,requires) VALUES(?,?,?)').run(title,resource,requires||null);
    if(!row.changes)throw new InvalidInput('Use a new skill name.');
    res.json({id:row.lastInsertRowid});
  });
  app.post('/api/master',(req,res)=>{
    if(!db.prepare(`UPDATE skills SET mastered=1,review=date('now','+7 days') WHERE id=? AND
      (requires IS NULL OR requires IN (SELECT id FROM skills WHERE mastered=1))`).run(z.number().int().parse(req.body?.id)).changes)
      throw new InvalidInput('Complete the prerequisite first.');
    res.json({ok:true});
  });
  app.post('/api/demo',(_,res)=>{
    db.exec("INSERT OR IGNORE INTO skills(id,title,resource) VALUES(-1,'Arrays','Chapter 1');INSERT OR IGNORE INTO skills(id,title,resource,requires) SELECT -2,'Sorting','Chapter 2',-1 WHERE EXISTS(SELECT 1 FROM skills WHERE id=-1)");
    res.json({ok:true});
  });
});
