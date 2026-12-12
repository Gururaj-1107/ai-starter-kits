import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';

const text=z.string().trim().min(1).max(160);
serveLocal('incident-status',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  const latest=db.prepare("SELECT kind FROM events WHERE service=? AND kind!='maintenance' ORDER BY id DESC LIMIT 1");
  app.get('/api/services',(_req,res)=>{
    const now=Date.now();
    res.json(db.prepare('SELECT * FROM services').all().map(service=>{
      const events=db.prepare('SELECT * FROM events WHERE service=? ORDER BY id DESC').all(service.id);
      const status=latest.get(service.id)?.kind==='outage'?'outage':
        events.some(e=>e.kind==='maintenance'&&e.start<=now&&now<e.end)?'maintenance':'operational';
      return {...service,status,events};
    }));
  });
  app.post('/api/services',(req,res)=>{
    const result=db.prepare('INSERT OR IGNORE INTO services(name) VALUES(?)').run(text.parse(req.body?.name));
    if(!result.changes) throw new InvalidInput('Service already registered.');
    res.json({id:result.lastInsertRowid});
  });
  app.post('/api/events',(req,res)=>{
    const {service,kind,note}=z.object({service:z.coerce.number().int(),kind:z.enum(['outage','resolved','maintenance']),note:text}).parse(req.body);
    if(!db.prepare('SELECT id FROM services WHERE id=?').get(service)) throw new InvalidInput('Unknown service.');
    let start=Date.now(),end=null;
    if(kind==='maintenance'){
      start=Date.parse(z.iso.datetime().parse(req.body.start));
      end=Date.parse(z.iso.datetime().parse(req.body.end));
      if(start>=end) throw new InvalidInput('End must follow start.');
    }else if((latest.get(service)?.kind==='outage')===(kind==='outage')) throw new InvalidInput('Status already recorded.');
    db.prepare('INSERT INTO events(service,kind,note,start,end) VALUES(?,?,?,?,?)').run(service,kind,note,start,end);
    res.json({ok:true});
  });
  app.post('/api/demo',(_req,res)=>{
    db.exec("INSERT OR IGNORE INTO services(name) VALUES('Sample login API')");
    res.json({ok:true});
  });
});
