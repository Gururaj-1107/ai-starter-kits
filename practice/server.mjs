import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const cell=z.string().trim().min(1).max(120).regex(/^[^=+@,\-"\r\n][^,"\r\n]*$/);
const problem=z.object({title:cell,topic:cell,difficulty:z.enum(['easy','medium','hard'])});
serveLocal('practice',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  // feature registrations
  const add=db.prepare('INSERT OR IGNORE INTO problems(title,topic,difficulty) VALUES(?,?,?)');
  app.get('/api/desk',(_req,res)=>res.json({
    problems:db.prepare(`SELECT *,coalesce(revision<=date('now'),0) due FROM problems ORDER BY due DESC,revision,title`).all(),
    attempts:db.prepare('SELECT * FROM attempts ORDER BY id DESC LIMIT 100').all(),
    weak:db.prepare(`SELECT topic,count(*) tries,sum(result='retry') misses FROM attempts
      JOIN problems ON problems.id=attempts.problem GROUP BY topic HAVING misses>0 ORDER BY misses*1.0/tries DESC`).all()
  }));
  app.post('/api/problems',(req,res)=>{
    const {title,topic,difficulty}=problem.parse(req.body);
    const row=add.run(title,topic,difficulty);
    if(!row.changes)throw new InvalidInput('Use a unique problem title.');
    res.json({id:row.lastInsertRowid});
  });
  app.post('/api/attempts',(req,res)=>{
    const {id,result}=z.object({id:z.coerce.number().int(),result:z.enum(['solved','retry'])}).parse(req.body);
    db.exec('BEGIN');
    try{
      if(!db.prepare(`UPDATE problems SET revision=date('now',?) WHERE id=?`).run(result==='retry'?'+1 day':'+7 days',id).changes)
        throw new InvalidInput('Unknown problem.');
      db.prepare('INSERT INTO attempts(problem,result) VALUES(?,?)').run(id,result);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    res.json({ok:true});
  });
  app.get('/api/problems.csv',(_req,res)=>{
    const rows=db.prepare('SELECT title,topic,difficulty FROM problems ORDER BY id').all();
    res.attachment('problems.csv').send(['title,topic,difficulty',...rows.map(r=>Object.values(r).join(','))].join('\r\n'));
  });
  app.post('/api/import',(req,res)=>{
    const [header,...lines]=z.string().max(24000).parse(req.body?.csv).trim().split(/\r?\n/);
    if(header!=='title,topic,difficulty'||!lines.length||lines.length>100)throw new InvalidInput('Check the header and enter 1-100 rows.');
    const rows=lines.map(line=>{
      const [title,topic,difficulty]=z.array(z.string()).length(3).parse(line.split(','));
      return problem.parse({title,topic,difficulty});
    });
    let added=0;
    db.exec('BEGIN');
    try{
      for(const row of rows)added+=add.run(row.title,row.topic,row.difficulty).changes;
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    res.json({added});
  });
  app.post('/api/demo',(_req,res)=>{add.run('Island count','Graphs','medium');res.json({ok:true});});
},'128kb');
