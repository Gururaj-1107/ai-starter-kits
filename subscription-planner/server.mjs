import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(100);
serveLocal('subscription-planner',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  const list=()=>db.prepare('SELECT * FROM subscriptions ORDER BY renewal').all();
  app.get('/api/budget',(_req,res)=>{
    const rows=list(), totals=new Map();
    for(const item of rows.filter(r=>!r.cancelled)){
      totals.set(item.category,(totals.get(item.category)??0)+item.cents*(item.cycle==='monthly'?12:1));
    }
    const annual=[...totals.values()].reduce((a,b)=>a+b,0);
    res.json({rows,annual,monthly:Math.round(annual/12),categories:[...totals]});
  });
  app.post('/api/subscriptions',(req,res)=>{
    const {name,category,cents,cycle,renewal}=z.object({name:text,category:text,cents:z.coerce.number().int().min(1).max(100000000),
      cycle:z.enum(['monthly','annual']),renewal:z.iso.date()}).parse(req.body);
    res.json({id:db.prepare('INSERT INTO subscriptions(name,category,cents,cycle,renewal) VALUES(?,?,?,?,?)')
      .run(name,category,cents,cycle,renewal).lastInsertRowid});
  });
  app.post('/api/cancel',(req,res)=>{
    if(!db.prepare('UPDATE subscriptions SET cancelled=1 WHERE id=? AND cancelled=0').run(z.number().int().parse(req.body?.id)).changes)
      throw new InvalidInput('Choose an active subscription.');
    res.json({ok:true});
  });
  app.get('/api/budget.csv',(_req,res)=>{
    const quote=value=>'"'+String(value).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
    const lines=list().map(r=>[r.name,r.category,r.cents,r.cycle,r.renewal,r.cancelled].map(quote).join(','));
    res.attachment('subscriptions.csv').send(['name,category,cents,cycle,renewal,cancelled',...lines].join('\r\n'));
  });
  app.post('/api/demo',(_req,res)=>{
    db.exec("INSERT OR IGNORE INTO subscriptions VALUES(-1,'Studio','Tools',900,'monthly',date('now','+1 month'),0)");
    res.json({ok:true});
  });
});
