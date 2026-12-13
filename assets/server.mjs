import {z} from 'zod';
import {serveLocal,InvalidInput} from '../local-workspace/server.mjs';
const text=z.string().trim().min(1).max(120);
const digest=z.string().regex(/^[a-f0-9]{64}$/i).toLowerCase();
serveLocal('assets',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
 app.get('/api/library',(_,res)=>res.json({
  assets:db.prepare('SELECT * FROM assets ORDER BY title').all(),
  versions:db.prepare('SELECT * FROM versions ORDER BY id DESC').all()
 }));
 function add(id,name,hash){
  if(db.prepare('SELECT id FROM versions WHERE digest=?').get(hash))throw new InvalidInput('Duplicate file fingerprint.');
  db.prepare('INSERT INTO versions(asset,filename,digest) VALUES (?,?,?)').run(id,name,hash);
 }
 app.post('/api/assets',(req,res)=>{
  const row=z.strictObject({title:text,collection:text,tags:text,filename:text,digest}).parse(req.body);
  db.exec('BEGIN');
  try{
   const id=db.prepare('INSERT INTO assets(title,collection,tags) VALUES (?,?,?)').run(row.title,row.collection,row.tags).lastInsertRowid;
   add(id,row.filename,row.digest);
   db.exec('COMMIT');res.json({id});
  }catch(error){db.exec('ROLLBACK');throw error;}
 });
 app.post('/api/versions',(req,res)=>{
  const {asset,filename,digest:hash}=z.strictObject({asset:z.coerce.number().int().positive(),filename:text,digest}).parse(req.body);
  if(!db.prepare('SELECT id FROM assets WHERE id=?').get(asset))throw new InvalidInput('Select a saved asset.');
  add(asset,filename,hash);res.json({asset});
 });
 app.post('/api/demo',(_,res)=>{
  const hash='a'.repeat(64);
  if(!db.prepare('SELECT id FROM versions WHERE digest=?').get(hash)){
   const id=db.prepare('INSERT INTO assets(title,collection,tags) VALUES (?,?,?)').run('Logo','Media kit','brand,vector').lastInsertRowid;
   add(id,'logo.svg',hash);
  }
  res.json({ok:true});
 });
});
