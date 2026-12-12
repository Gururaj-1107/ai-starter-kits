import {z} from 'zod';
import {Failure,input,requireRole,serve} from '../ops/server.mjs';

await serve('equipment-lending','equipment-lending/migrations/001-init.sql',(app,db)=>{
  app.get('/api/items',async (_req,res)=>{
    const {id,role}=res.locals.user;
    const {rows}=await db.query(`SELECT e.*, l.id AS loan, l.due,
      CASE WHEN $1='custodian' THEN u.email END AS holder,
      l.borrower=$2 AS mine, l.checked_out IS NOT NULL AS borrowed, l.due<now() AS overdue
      FROM equipment e LEFT JOIN loans l ON e.id=l.item AND l.returned IS NULL
      LEFT JOIN "user" u ON u.id=l.borrower ORDER BY e.label`,[role,id]);
    res.json(rows);
  });
  app.post('/api/items',async(req,res)=>{
    requireRole(res.locals.user,'custodian');
    const label=input(z.string().trim().min(1).max(100),req.body?.label);
    const {rows}=await db.query('INSERT INTO equipment(label) VALUES($1) ON CONFLICT DO NOTHING RETURNING id',[label]);
    if(!rows.length) throw new Failure(409,'Label already registered.');
    res.status(201).json(rows[0]);
  });
  app.post('/api/items/:id/reserve',async(req,res)=>{
    requireRole(res.locals.user,'borrower');
    const days=input(z.coerce.number().int().min(1).max(30),req.body?.days);
    const {rows}=await db.query(`INSERT INTO loans(item,borrower,due)
      SELECT id,$2,now()+make_interval(days=>$3) FROM equipment WHERE id=$1
      ON CONFLICT DO NOTHING RETURNING id`,[input(z.uuid(),req.params.id),res.locals.user.id,days]);
    if(!rows.length) throw new Failure(409,'Item unavailable.');
    res.status(201).json(rows[0]);
  });
  app.post('/api/loans/:id/:action',async(req,res)=>{
    requireRole(res.locals.user,'custodian');
    const action=input(z.enum(['checkout','return','cancel']),req.params.action);
    const update={
      checkout:'checked_out=now() WHERE checked_out IS NULL AND due>now()',
      cancel:'returned=now() WHERE checked_out IS NULL',
      return:'returned=now() WHERE checked_out IS NOT NULL'
    }[action];
    const result=await db.query('UPDATE loans SET '+update+' AND id=$1 AND returned IS NULL',[input(z.uuid(),req.params.id)]);
    if(!result.rowCount) throw new Failure(409,'Invalid loan transition. Cancel expired reservations.');
    res.json({ok:true});
  });
},{defaultRole:'borrower'});
