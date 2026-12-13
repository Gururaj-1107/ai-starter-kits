import {z} from 'zod';
import {Failure,input,requireRole,serve} from '../ops/server.mjs';

const text=z.string().trim().min(1).max(160);
const score=z.coerce.number().int().min(1).max(5);
await serve('recruitment','recruitment/migrations/001-init.sql',async(app,db)=>{
  // feature registrations
  app.get('/api/board',async(_req,res)=>{
    const {id,role}=res.locals.user;
    const {rows}=await db.query(`SELECT c.*,j.title FROM candidates c JOIN jobs j ON c.job=j.id
      WHERE $1='recruiter' OR reviewer=$2 ORDER BY interview,c.id`,[role,id]);
    const jobs=role==='recruiter'?(await db.query('SELECT * FROM jobs ORDER BY title')).rows:[];
    res.json({jobs,candidates:rows});
  });
  app.post('/api/jobs',async(req,res)=>{
    requireRole(res.locals.user,'recruiter');
    res.status(201).json((await db.query('INSERT INTO jobs(title) VALUES($1) RETURNING id',[input(text,req.body?.title)])).rows[0]);
  });
  app.post('/api/candidates',async(req,res)=>{
    requireRole(res.locals.user,'recruiter');
    const {job,candidate}=input(z.object({job:z.uuid(),candidate:text}),req.body);
    const {rows}=await db.query('INSERT INTO candidates(job,candidate) SELECT id,$2 FROM jobs WHERE id=$1 RETURNING id',[job,candidate]);
    if(!rows.length)throw new Failure(404,'Job unavailable.');
    res.status(201).json(rows[0]);
  });
  app.post('/api/schedule',async(req,res)=>{
    requireRole(res.locals.user,'recruiter');
    const {id,reviewer,interview}=input(z.object({id:z.uuid(),reviewer:text,interview:z.iso.datetime()}),req.body);
    try{
      const {rowCount}=await db.query(`UPDATE candidates SET stage='scheduled',reviewer=$2,interview=$3
        WHERE id=$1 AND stage='applied' AND $3::timestamptz>now()
        AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=$2 AND role='reviewer')`,[id,reviewer,interview]);
      if(!rowCount)throw new Failure(409,'Check the candidate, reviewer and future time.');
    }catch(error){if(error.code==='23505')throw new Failure(409,'Reviewer is already booked.');throw error;}
    res.json({ok:true});
  });
  app.post('/api/evaluate',async(req,res)=>{
    requireRole(res.locals.user,'reviewer');
    const {id,skill,communication,feedback}=input(z.object({id:z.uuid(),skill:score,communication:score,feedback:text}),req.body);
    const {rowCount}=await db.query(`UPDATE candidates SET stage='evaluated',skill=$3,communication=$4,feedback=$5
      WHERE id=$1 AND reviewer=$2 AND stage='scheduled'`,[id,res.locals.user.id,skill,communication,feedback]);
    if(!rowCount)throw new Failure(409,'No pending assignment.');
    res.json({ok:true});
  });
  app.post('/api/decision',async(req,res)=>{
    requireRole(res.locals.user,'recruiter');
    const {id,stage}=input(z.object({id:z.uuid(),stage:z.enum(['hired','declined'])}),req.body);
    if(!(await db.query("UPDATE candidates SET stage=$2 WHERE id=$1 AND stage='evaluated'",[id,stage])).rowCount)
      throw new Failure(409,'Evaluate the interview first.');
    res.json({ok:true});
  });
});
