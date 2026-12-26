import {z} from 'zod';
const label=z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/).refine(s=>!/(?:^gh[pousr]_|^sk-|^AIza|^eyJ)/i.test(s));
const count=z.number().int().min(0).max(1e9);
export const methods=['scratch','starter','optimized','continued','repair'];
export const fields=['project','task','session','agent','model','environment','checks'];
export const metrics=['input','output','cached','seconds','retries'];
const run=z.strictObject({...Object.fromEntries(fields.map(k=>[k,label])),method:z.enum(methods),
 outcome:z.enum(['pending','failed','passed']),input:count.positive(),output:count,cached:count.nullable(),
 retries:count,seconds:count.positive(),date:z.string().datetime()}).refine(r=>r.cached===null||r.cached<=r.input);
const schema=z.strictObject({version:z.literal(1),runs:z.array(run).min(1).max(500)});
export const columns=[...fields,'method','outcome',...metrics,'date'];
export const key=r=>[r.project,r.task,r.session].join('/');
export function parseUsage(source){
 if(source.length>524288)throw Error();
 const text=source.trim();
 if(text.startsWith('{'))return schema.parse(JSON.parse(text)).runs;
 const [header,...lines]=text.split(/\r?\n/);
 if(header!==columns.join(','))throw Error();
 return schema.parse({version:1,runs:lines.map(line=>{
  const values=line.split(',');
  if(values.length!==columns.length)throw Error();
  return Object.fromEntries(columns.map((k,i)=>{
   const v=values[i];
   if(!metrics.includes(k))return [k,v];
   if(k==='cached'&&!v)return [k,null];
   if(!/^\d+$/.test(v))throw Error();
   return [k,Number(v)];
  }));
 })}).runs;
}
export function mergeRuns(old,added){
 const rows=new Map(old.map(r=>[key(r),r]));
 for(const r of added){
  if(rows.has(key(r)))throw Error('Duplicate project, task and session. Use a new session ID.');
  rows.set(key(r),r);
 }
 if(rows.size>500)throw Error('Export and remove older sessions first.');
 return [...rows.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
}
export const total=r=>r.input+r.output;
export function matches(a,b){
 return a.outcome==='passed'&&b.outcome==='passed'&&a.method!==b.method&&
 ['project','task','model','agent','environment','checks'].every(k=>a[k]===b[k]);
}
export function usageStore(update){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('starter-usage',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('history');
  req.onerror=req.onblocked=()=>reject(Error('Device storage unavailable.'));
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('history',update?'readwrite':'readonly');
   const table=tx.objectStore('history'),get=table.get('runs');
   let next;
   get.onsuccess=()=>{
    try{
     const rows=z.array(run).max(500).parse(get.result??[]);
     next=update?update(rows):rows;
     if(update)table.put(next,'runs');
    }catch(e){reject(e);tx.abort()}
   };
   tx.oncomplete=()=>resolve(next);
   tx.onabort=()=>reject(Error('Device storage unavailable.'));
   db.close();
  };
 });
}
