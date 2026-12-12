import {z} from 'zod';
import {Failure,input,requireRole,serve} from '../ops/server.mjs';

const score=z.coerce.number().int().min(0).max(10);
await serve('hackathon-judging','hackathon-judging/migrations/001-init.sql',(app,db)=>{
  app.get('/api/entries',async(_req,res)=>{
    const {id,role}=res.locals.user;
    const {rows}=await db.query(`SELECT e.id,e.title,e.summary,e.published,
      CASE WHEN e.published OR $1='organizer' THEN round(avg(impact*0.6+craft*0.4),2) END AS result,
      count(s.judge) AS assigned,count(s.impact) AS rated,
      bool_or(s.judge=$2 AND s.impact IS NULL) AS pending
      FROM entries e LEFT JOIN scores s ON s.entry=e.id
      WHERE e.published OR e.owner=$2 OR $1='organizer' OR ($1='judge' AND EXISTS(
        SELECT 1 FROM scores a WHERE a.entry=e.id AND a.judge=$2))
      GROUP BY e.id ORDER BY result DESC NULLS LAST,e.title`,[role,id]);
    res.json(rows);
  });
  app.post('/api/entries',async(req,res)=>{
    requireRole(res.locals.user,'team');
    const {title,summary}=input(z.object({title:z.string().trim().min(1).max(120),summary:z.string().trim().min(1).max(2000)}),req.body);
    const {rows}=await db.query('INSERT INTO entries(owner,title,summary) VALUES($1,$2,$3) RETURNING id',[res.locals.user.id,title,summary]);
    res.status(201).json(rows[0]);
  });
  app.post('/api/entries/:id/assign',async(req,res)=>{
    requireRole(res.locals.user,'organizer');
    const judge=input(z.string().trim().min(1).max(150),req.body?.judge);
    const {rowCount}=await db.query(`INSERT INTO scores(entry,judge)
      SELECT e.id,r.user_id FROM entries e JOIN staff_roles r ON r.user_id=$2 AND r.role='judge'
      WHERE e.id=$1 AND e.owner<>r.user_id AND NOT e.published FOR UPDATE OF e`,[input(z.uuid(),req.params.id),judge]);
    if(!rowCount)throw new Failure(409,'Choose an independent registered judge for an open submission.');
    res.json({ok:true});
  });
  app.post('/api/entries/:id/rate',async(req,res)=>{
    requireRole(res.locals.user,'judge');
    const {impact,craft}=input(z.object({impact:score,craft:score}),req.body);
    const {rowCount}=await db.query('UPDATE scores SET impact=$1,craft=$2 WHERE entry=$3 AND judge=$4 AND impact IS NULL',
      [impact,craft,input(z.uuid(),req.params.id),res.locals.user.id]);
    if(!rowCount)throw new Failure(409,'No outstanding assignment.');
    res.json({ok:true});
  });
  app.post('/api/entries/:id/publish',async(req,res)=>{
    requireRole(res.locals.user,'organizer');
    const dbClient=await db.connect();
    try{
      await dbClient.query('BEGIN');
      const id=input(z.uuid(),req.params.id);
      await dbClient.query('SELECT id FROM entries WHERE id=$1 FOR UPDATE',[id]);
      const {rowCount}=await dbClient.query(`UPDATE entries SET published=true WHERE id=$1 AND NOT published
        AND EXISTS(SELECT 1 FROM scores WHERE entry=$1)
        AND NOT EXISTS(SELECT 1 FROM scores WHERE entry=$1 AND impact IS NULL)`,[id]);
      if(!rowCount)throw new Failure(409,'Complete all assigned scores before publishing once.');
      await dbClient.query('COMMIT');
      res.json({ok:true});
    }catch(error){await dbClient.query('ROLLBACK');throw error;}
    finally{dbClient.release();}
  });
},{defaultRole:'team'});
