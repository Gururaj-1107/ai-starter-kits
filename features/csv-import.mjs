import {z} from 'zod';
export function register(app,db,kind){
 const warehouse=kind==='warehouse';
 const fields=warehouse?['sku','location','units']:['title','budget'];
 const label=z.string().trim().min(1).max(70).regex(/^[^=+@\-\x00-\x1f]/);
 const number=z.string().regex(/^[1-9]\d{0,7}$/).transform(Number);
 const input=z.array(warehouse?z.tuple([label,label,number]):z.tuple([label,number])).min(1).max(25);
 const allowed=res=>!warehouse||res.locals.user.role==='manager';
 app.get('/api/features/csv-import',(_,res)=>allowed(res)?res.json({fields}):res.status(403).json({error:'Manager only'}));
 app.post('/api/features/csv-import',async(req,res)=>{
   if(!allowed(res))return res.status(403).json({error:'Manager only'});
   const parsed=input.safeParse(req.body?.rows);
   if(!parsed.success)return res.status(400).json({error:'Check row '+(1+Number(parsed.error.issues[0].path[0]??0))+' and positive whole numbers.'});
   const rows=parsed.data;
   if(new Set(rows.map(r=>JSON.stringify(r.slice(0,-1)))).size!==rows.length)return res.status(400).json({error:'Duplicate key in batch.'});
   const connection=warehouse?await db.connect():db;
   const run=async(sql,args=[])=>warehouse?connection.query(sql,args):connection.prepare(sql).run(...args);
   try{
     await run('BEGIN');
     for(const values of rows){
       if(warehouse)await run("WITH item AS (INSERT INTO stock(sku,location,units) VALUES ($1,$2,$3::integer) RETURNING id) INSERT INTO movements(actor,bin,delta,reason) SELECT $4,id,$3::integer,'import' FROM item",[...values,res.locals.user.id]);
       else await run('INSERT INTO projects(title,budget) VALUES (?,?)',values);
     }
     await run(req.body.commit===true?'COMMIT':'ROLLBACK');
     res.json({rows,committed:req.body.commit===true});
   }catch(e){
     await run('ROLLBACK');
     if(e.code==='23505'||e.errcode===2067)return res.status(409).json({error:'A record already exists. No rows changed.'});
     throw e;
   }finally{if(warehouse)connection.release();}
 });
}
