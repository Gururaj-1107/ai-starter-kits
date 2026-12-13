import {z} from 'zod';
import {Failure,input,requireRole,serve} from '../ops/server.mjs';

await serve('service-sla','service-sla/migrations/001-init.sql',async(app,db)=>{
  // feature registrations
  app.get('/api/tickets',async(_req,res)=>{
    const {id,role}=res.locals.user;
    const {rows}=await db.query(`SELECT id,subject,priority,due,created,assigned,response,answered,
      coalesce(answered,now())>due AS late FROM tickets
      WHERE owner=$1 OR ($2='agent' AND agent=$1) OR $2='dispatcher' ORDER BY due`,[id,role]);
    res.json(rows);
  });
  app.post('/api/tickets',async(req,res)=>{
    requireRole(res.locals.user,'customer');
    const {subject,priority}=input(z.object({subject:z.string().trim().min(1).max(500),priority:z.enum(['urgent','normal'])}),req.body);
    const {rows}=await db.query(`INSERT INTO tickets(owner,subject,priority,due)
      VALUES($1,$2,$3,now()+make_interval(hours=>$4)) RETURNING id`,[res.locals.user.id,subject,priority,priority==='urgent'?2:24]);
    res.status(201).json(rows[0]);
  });
  app.post('/api/tickets/:id/assign',async(req,res)=>{
    requireRole(res.locals.user,'dispatcher');
    const {rowCount}=await db.query(`UPDATE tickets SET agent=$2,assigned=now() WHERE id=$1 AND assigned IS NULL
      AND owner<>$2 AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$2 AND role='agent')`,
      [input(z.uuid(),req.params.id),input(z.string().trim().min(1).max(150),req.body?.agent)]);
    if(!rowCount)throw new Failure(409,'Check the agent ID and assignment.');
    res.json({ok:true});
  });
  app.post('/api/tickets/:id/respond',async(req,res)=>{
    requireRole(res.locals.user,'agent');
    const {rowCount}=await db.query('UPDATE tickets SET response=$1,answered=now() WHERE id=$2 AND agent=$3 AND answered IS NULL',
      [input(z.string().trim().min(1).max(1500),req.body?.response),input(z.uuid(),req.params.id),res.locals.user.id]);
    if(!rowCount)throw new Failure(409,'No open assignment.');
    res.json({ok:true});
  });
},{defaultRole:'customer'});
