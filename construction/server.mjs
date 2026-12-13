import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(120);
const amount=z.coerce.number().int().min(1).max(1000000000);
const id=z.coerce.number().int();
serveLocal('construction',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  // feature registrations
  const report=()=>db.prepare(`SELECT p.*,coalesce(sum(cents),0) actual,coalesce(sum(cents),0)-budget variance
    FROM projects p LEFT JOIN expenses e ON e.project=p.id GROUP BY p.id ORDER BY p.id`).all();
  app.get('/api/desk',(_req,res)=>res.json({projects:report(),milestones:db.prepare('SELECT * FROM milestones ORDER BY due').all(),
    expenses:db.prepare('SELECT * FROM expenses ORDER BY id DESC').all()}));
  app.get('/api/report.csv',(_req,res)=>{
    const lines=report().map(p=>['"'+p.title.replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"',p.budget,p.actual,p.variance].join(','));
    res.attachment('variance.csv').send(['project,planned_cents,actual_cents,variance_cents',...lines].join('\r\n'));
  });
  app.post('/api/projects',(req,res)=>{
    const {title,budget}=z.object({title:text,budget:amount}).parse(req.body);
    const row=db.prepare('INSERT OR IGNORE INTO projects(title,budget) VALUES(?,?)').run(title,budget);
    if(!row.changes)throw new InvalidInput('Project title is taken.');
    res.json({id:row.lastInsertRowid});
  });
  function project(value){
    const key=id.parse(value);
    if(!db.prepare('SELECT id FROM projects WHERE id=?').get(key))throw new InvalidInput('Unknown project.');
    return key;
  }
  app.post('/api/expenses',(req,res)=>{
    const {supplier,material,cents}=z.object({supplier:text,material:text,cents:amount}).parse(req.body);
    db.prepare('INSERT INTO expenses(project,supplier,material,cents) VALUES(?,?,?,?)').run(project(req.body.project),supplier,material,cents);
    res.json({ok:true});
  });
  app.post('/api/milestones',(req,res)=>{
    const {title,due}=z.object({title:text,due:z.iso.date()}).parse(req.body);
    const row=db.prepare('INSERT INTO milestones(project,title,due) VALUES(?,?,?)').run(project(req.body.project),title,due);
    res.json({id:row.lastInsertRowid});
  });
  app.post('/api/finish',(req,res)=>{
    if(!db.prepare('UPDATE milestones SET done=1 WHERE id=? AND done=0').run(id.parse(req.body?.id)).changes)
      throw new InvalidInput('Choose a pending milestone.');
    res.json({ok:true});
  });
  app.post('/api/demo',(_req,res)=>{
    db.prepare('INSERT OR IGNORE INTO projects(title,budget) VALUES(?,?)').run('Park pavilion',500000);
    res.json({ok:true});
  });
});
