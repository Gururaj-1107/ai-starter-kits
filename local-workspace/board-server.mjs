import {z} from 'zod';
import {InvalidInput} from './server.mjs';

const text=z.string().trim().min(1).max(90);
const id=z.number().int().positive();
const today=()=>new Date().toISOString().slice(0,10);
export function registerBoard(app,db,spec){
 const {kind}=spec;
 const single=['exchange','dispatch'].includes(kind);
 function list(req,res){
  const groups=db.prepare('SELECT * FROM groups_list ORDER BY day,id').all();
  const slots=db.prepare('SELECT * FROM slots ORDER BY id').all();
  res.json(groups.map(g=>({...g,slots:slots.filter(s=>s.group_id===g.id)})));
 }
 function write(fn){
  return (req,res)=>{
   db.exec('BEGIN IMMEDIATE');
   try{fn(req.body);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
   list(req,res);
  };
 }
 app.get('/api/board',list);
 const insert=db.prepare('INSERT INTO groups_list(title,day,capacity) VALUES (?,?,?)');
 app.post('/api/demo',write(()=>{
  if(!db.prepare('SELECT 1 FROM groups_list LIMIT 1').get()){
   for(const title of spec.samples)insert.run(title,today(),single?1:4);
  }
 }));
 app.post('/api/groups',write(body=>{
  const {title,day,capacity}=z.strictObject({title:text,day:z.iso.date(),capacity:z.coerce.number().int().min(1).max(single?1:500)}).parse(body);
  if(day<today()||db.prepare('SELECT id FROM groups_list WHERE title=? COLLATE NOCASE AND day=?').get(title,day))throw new InvalidInput('Use a current or future date and a distinct title.');
  insert.run(title,day,capacity);
 }));
 app.post('/api/assign',write(body=>{
  const {group,name}=z.strictObject({group:id,name:text}).parse(body);
  const g=db.prepare('SELECT * FROM groups_list WHERE id=?').get(group);
  if(!g||g.shipped||(kind==='rescue'&&g.day<today()))throw new InvalidInput('Choose an available record.');
  const entries=db.prepare('SELECT * FROM slots WHERE group_id=?').all(group).filter(s=>kind!=='exchange'||!s.closed);
  if(entries.length>=g.capacity||entries.some(s=>s.name.toLowerCase()===name.toLowerCase()))throw new InvalidInput('Capacity reached or entry already present.');
  if(['dispatch','shiftboard'].includes(kind)&&db.prepare('SELECT 1 FROM slots s JOIN groups_list g ON g.id=s.group_id WHERE g.day=? AND s.name=? COLLATE NOCASE').get(g.day,name))throw new InvalidInput('Already booked on this day.');
  db.prepare('INSERT INTO slots(group_id,name) VALUES (?,?)').run(group,name);
 }));
 app.post('/api/finish',write(body=>{
  const key=id.parse(body?.id);
  const entry=db.prepare('SELECT day FROM slots JOIN groups_list ON group_id=groups_list.id WHERE slots.id=? AND closed=0').get(key);
  if(!entry||(kind==='rescue'&&entry.day<today()))throw new InvalidInput('Choose an active entry.');
  db.prepare('UPDATE slots SET closed=1 WHERE id=?').run(key);
 }));
 if(kind==='maintainer')app.post('/api/ship',write(body=>{
  const key=id.parse(body?.id);
  const slots=db.prepare('SELECT closed FROM slots WHERE group_id=?').all(key);
  if(!slots.length||slots.some(s=>!s.closed)||!db.prepare('UPDATE groups_list SET shipped=1 WHERE id=? AND shipped=0').run(key).changes)throw new InvalidInput('Resolve all issues before shipping.');
 }));
}
