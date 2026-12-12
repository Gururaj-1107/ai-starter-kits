import {z} from 'zod';
import {Failure,input,requireRole,serve} from '../ops/server.mjs';
import {transaction} from '../ops/database.mjs';

const positive=z.coerce.number().int().positive();
await serve('restaurant','restaurant/migrations/001-init.sql',(app,db)=>{
  app.get('/api/board',async(_req,res)=>{
    const manager=res.locals.user.role==='manager';
    const {rows:menu}=await db.query('SELECT * FROM dishes ORDER BY title');
    const {rows:orders}=await db.query(`SELECT o.*,sum(l.price*l.qty)::int total,
      string_agg(l.qty::text||' x '||d.title,', ' ORDER BY d.title) items
      FROM orders o JOIN lines l ON l.ticket=o.id JOIN dishes d ON d.id=l.dish
      WHERE o.status<>'paid' GROUP BY o.id ORDER BY o.created`);
    const sales=manager?(await db.query(`SELECT (paid AT TIME ZONE 'UTC')::date::text AS sale_day,
      sum(price*qty) total,count(distinct ticket) bills FROM orders JOIN lines ON orders.id=ticket
      WHERE status='paid' GROUP BY 1 ORDER BY 1 DESC LIMIT 31`)).rows:[];
    res.json({menu,orders,sales});
  });
  app.post('/api/menu',async(req,res)=>{
    requireRole(res.locals.user,'manager');
    const {title,cents}=input(z.object({title:z.string().trim().min(1).max(100),cents:positive.max(1000000)}),req.body);
    res.status(201).json((await db.query('INSERT INTO dishes(title,cents) VALUES($1,$2) RETURNING id',[title,cents])).rows[0]);
  });
  app.post('/api/availability',async(req,res)=>{
    requireRole(res.locals.user,'manager');
    const {id,available}=input(z.object({id:z.uuid(),available:z.boolean()}),req.body);
    if(!(await db.query('UPDATE dishes SET available=$2 WHERE id=$1',[id,available])).rowCount)throw new Failure(404,'Unknown dish.');
    res.json({ok:true});
  });
  app.post('/api/orders',async(req,res)=>{
    requireRole(res.locals.user,'server');
    const {seat,items}=input(z.object({seat:positive.max(500),items:z.array(z.object({dish:z.uuid(),qty:positive.max(50)})).min(1).max(30)}),req.body);
    const saved=await transaction(db,async client=>{
      const {rows:[order]}=await client.query('INSERT INTO orders(seat) VALUES($1) ON CONFLICT DO NOTHING RETURNING id',[seat]);
      if(!order)throw new Failure(409,'Table already has an open bill.');
      for(const {dish,qty} of items){
        const {rowCount}=await client.query(`INSERT INTO lines(ticket,dish,price,qty)
          SELECT $1,id,cents,$3 FROM dishes WHERE id=$2 AND available ON CONFLICT DO NOTHING`,[order.id,dish,qty]);
        if(!rowCount)throw new Failure(409,'Item is unavailable or duplicated.');
      }
      return order;
    });
    res.status(201).json(saved);
  });
  app.post('/api/advance',async(req,res)=>{
    const {id,status}=input(z.object({id:z.uuid(),status:z.enum(['cooking','served','paid'])}),req.body);
    requireRole(res.locals.user,status==='cooking'?'kitchen':'server');
    const before={cooking:'queued',served:'cooking',paid:'served'}[status];
    const {rowCount}=await db.query(`UPDATE orders SET status=$2,paid=CASE WHEN $2='paid' THEN now() END
      WHERE id=$1 AND status=$3`,[id,status,before]);
    if(!rowCount)throw new Failure(409,'Refresh and check the ticket stage.');
    res.json({ok:true});
  });
});
