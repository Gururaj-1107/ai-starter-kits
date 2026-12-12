import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(120);
serveLocal('experiment-tracker',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  const list=()=>db.prepare('SELECT * FROM experiments ORDER BY id DESC').all().map(row=>({...row,
    runs:db.prepare('SELECT * FROM runs WHERE experiment=? ORDER BY id').all(row.id).map(r=>({...r,parameters:JSON.parse(r.parameters)}))}));
  app.get('/api/experiments',(_req,res)=>res.json(list()));
  app.get('/api/history',(_req,res)=>res.attachment('history.json').json(list()));
  app.post('/api/experiments',(req,res)=>{
    const {title,metric}=z.object({title:text,metric:text}).parse(req.body);
    res.json({id:db.prepare('INSERT INTO experiments(title,metric) VALUES(?,?)').run(title,metric).lastInsertRowid});
  });
  app.post('/api/runs',(req,res)=>{
    const {experiment,value,notes,parameters}=z.object({experiment:z.coerce.number().int(),value:z.union([z.number(),z.string().trim().min(1)]).pipe(z.coerce.number()),
      notes:z.string().trim().max(1500),parameters:z.string().max(2000)}).parse(req.body);
    let params;
    try{params=JSON.parse(parameters);}catch{throw new InvalidInput('Use a JSON object for parameters.');}
    if(!params||Array.isArray(params)||typeof params!=='object'||!Object.keys(params).length)throw new InvalidInput('Add at least one parameter.');
    if(!db.prepare('SELECT id FROM experiments WHERE id=?').get(experiment))throw new InvalidInput('Unknown experiment.');
    db.prepare('INSERT INTO runs(experiment,parameters,value,notes) VALUES(?,?,?,?)').run(experiment,parameters,value,notes);
    res.json({ok:true});
  });
  app.post('/api/demo',(_req,res)=>{
    db.exec("INSERT OR IGNORE INTO experiments VALUES(-1,'Search performance','Latency (ms)')");
    res.json({ok:true});
  });
});
