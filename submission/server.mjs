import {serve,requireRole,Failure} from '../ops/server.mjs';
import * as workflow from './workflow.mjs';

await serve('submission','submission/migrations/001-init.sql',(app,db)=>{
  app.get('/api/workspace',async(_req,res)=>{
    const {id,role}=res.locals.user;
    const data={};
    for(const [key,sql] of Object.entries(workflow.views))
      data[key]=(await db.query(sql,sql.includes('$2')?[id,role]:[id])).rows;
    res.json(data);
  });
  for(const [path,[role,fields,sql]] of Object.entries(workflow.actions)){
    app.post('/api/'+path,async(req,res)=>{
      requireRole(res.locals.user,role);
      const args=fields.split(' ').map(key=>{
        const v=req.body?.[key];
        if(!['string','number'].includes(typeof v)||!String(v).trim()||String(v).length>200)throw new Failure(400,'Check '+key);
        if(key==='deadline'&&!Number.isFinite(Date.parse(v)))throw new Failure(400,'Check deadline.');
        return String(v).trim();
      });
      try{
        const {rows}=await db.query(sql,[res.locals.user.id,...args]);
        if(!rows.length||rows[0].id===null)throw new Failure(409,'Check the record, permissions and workflow stage.');
        res.json(rows[0]);
      }catch(error){
        if(error.code==='23505')throw new Failure(409,'Already registered.');
        if(/^22|^235/.test(error.code))throw new Failure(400,'Check the field values.');
        throw error;
      }
    });
  }
},{publicRoutes(app,db){
  app.get('/api/showcase',async(_,res)=>res.json((await db.query(workflow.showcase)).rows));
}});
