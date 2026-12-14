import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(120);
const id=z.coerce.number().int().positive();
serveLocal('examprep',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  app.get('/api/examprep',(_,res)=>res.json({
    topics:db.prepare(`SELECT t.*,a.score,min(t.exam,coalesce(date(a.day,CASE WHEN score<60 THEN '+1 day'
        WHEN score<85 THEN '+3 days' ELSE '+7 days' END),date('now'))) AS review
      FROM topics t LEFT JOIN attempts a ON a.id=(SELECT max(id) FROM attempts WHERE topic=t.id)
      ORDER BY review,score`).all(),
    attempts:db.prepare('SELECT * FROM attempts ORDER BY id DESC').all()
  }));
  app.post('/api/topics',(req,res)=>{
    const row=z.strictObject({title:text,exam:z.iso.date()}).parse(req.body);
    if(row.exam<new Date().toISOString().slice(0,10))throw new InvalidInput('Enter a current or future exam date.');
    const saved=db.prepare('INSERT INTO topics(title,exam) VALUES (?,?)').run(row.title,row.exam);
    res.json({id:saved.lastInsertRowid});
  });
  app.post('/api/attempts',(req,res)=>{
    const row=z.strictObject({id,score:z.union([z.string().regex(/^\d+$/),z.number()]).pipe(z.coerce.number().int().min(0).max(100))}).parse(req.body);
    const saved=db.prepare("INSERT INTO attempts(topic,score,day) SELECT id,?,date('now') FROM topics WHERE id=? AND exam>=date('now')").run(row.score,row.id);
    if(!saved.changes)throw new InvalidInput('Select an upcoming exam.');
    res.json({ok:true});
  });
  app.post('/api/demo',(_,res)=>{
    if(!db.prepare('SELECT 1 FROM topics LIMIT 1').get()){
      const row=db.prepare("INSERT INTO topics(title,exam) VALUES ('Probability',date('now','+12 days'))").run();
      db.prepare("INSERT INTO attempts(topic,score,day) VALUES (?,52,date('now'))").run(row.lastInsertRowid);
    }
    res.json({ok:true});
  });
});
