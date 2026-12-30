import {z} from 'zod';
import {inventory,compare} from './task-review.mjs';
import {inspect,impact} from './impact.mjs';
import {unsafe} from './sections.mjs';
import {parseUsage} from './usage-history.mjs';

export const states=['Planned','In progress','Blocked','Ready for verification','Completed'];
const note=z.string().max(800).refine(v=>!unsafe.test(v)&&!/(?:bearer\s+\S+|(?:password|secret|token|api[_-]?key)\s*[:=]\s*\S+)/i.test(v));
const task=z.strictObject({id:z.uuid(),title:note,check:note,state:z.enum(states),evidence:note});
export const workspace=z.strictObject({
 version:z.literal(1),project:z.uuid(),key:note,root:note,stack:z.array(note).max(30),time:z.number().int().nonnegative(),
 name:note,goal:note,tasks:z.array(task).max(30),hashes:inventory,
 notes:z.strictObject({name:note,progress:note,issues:note,decisions:note,next:note,team:note,hours:note,mode:note}),
 draft:z.strictObject({change:note,accept:note,done:note}),agent:z.enum(['Generic','Codex','Claude Code','Cursor']),
 limit:z.union([500,1000,2000,4000,8000,16000].map(n=>z.literal(n))),
 runs:z.array(z.unknown()).max(500)
}).superRefine((v,ctx)=>{
 if(new Set(v.tasks.map(t=>t.id)).size!==v.tasks.length||v.tasks.some(t=>t.state==='Completed'&&!t.evidence.trim()))ctx.addIssue({code:'custom',message:'Invalid task'});
 if(v.runs.length)try{
  const runs=parseUsage(JSON.stringify({version:1,runs:v.runs}));
  if(runs.some(r=>r.project!==v.project))ctx.addIssue({code:'custom',message:'Incorrect usage project'});
 }catch{ctx.addIssue({code:'custom',message:'Invalid usage history'})}
});
export function localWorkspace(update){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('studio-workspaces',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'project'});
  req.onerror=req.onblocked=()=>reject(Error());
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('items',update?'readwrite':'readonly'),table=tx.objectStore('items');
   if(typeof update==='string')table.delete(update);
   else if(update)table.put(update);
   const all=table.getAll();
   tx.oncomplete=()=>resolve(all.result.map(r=>workspace.safeParse(r)).filter(r=>r.success).map(r=>r.data).sort((a,b)=>b.time-a.time));
   tx.onabort=()=>reject(Error());
   db.close();
  };
 });
}
export async function directoryFiles(handle){
 const result=[];let size=0,visited=0;
 const {privateProjectPath}=await import('./project-import.mjs');
 async function visit(h,prefix){
  for await(const entry of h.values()){
   const path=prefix+entry.name;
   if(++visited>5000||path.length>500)throw Error('Choose a smaller project folder.');
   if(privateProjectPath(path)||privateProjectPath(path+'/placeholder.js'))continue;
   if(entry.kind==='directory'){await visit(entry,path+'/');continue}
   const f=await entry.getFile();
   size+=f.size;
   if(size>33554432||result.length>=1000||f.size>4194304)throw Error('Project exceeds import limits.');
   result.push({webkitRelativePath:handle.name+'/'+path,size:f.size,arrayBuffer:()=>f.arrayBuffer()});
  }
 }
 await visit(handle,'');
 if(!result.length)throw Error('No eligible files.');
 return result;
}
const text=(files,p)=>{
 const raw=files?.get(p);
 return !raw||raw.length>160000?'':typeof raw==='string'?raw:new TextDecoder().decode(raw);
};
function deps(files,path){
 const raw=text(files,path);
 try{
  if(path.endsWith('package.json')){
   const data=JSON.parse(raw);
   return {...data.dependencies,...data.devDependencies};
  }
  return Object.fromEntries([...raw.matchAll(/^\s*([\w./-]+)(?:==|\s+v)([\d.]+)/gm)].map(m=>[m[1],m[2]]));
 }catch{return {}}
}
export function analyze(files,previous,rows,graph=inspect(files)){
 const old=previous?inspect(previous):null;
 const endpoints=new Map();
 for(const p of graph.paths.slice(0,400)){
  for(const [,url] of text(files,p).matchAll(/["'\x60](\/api(?:\/[\w.-]+)*)["'\x60?]/g)){
   if(!endpoints.has(url))endpoints.set(url,new Set());
   endpoints.get(url).add(p);
  }
 }
 return rows.map(({kind,path,reason})=>{
  const related=new Set(graph.links.get(path)??[]);
  for(const g of [graph,old])if(g)for(const [p,refs] of g.links)if(refs.includes(path))related.add(p);
  const routes=[],versions=[];
  for(const [url,paths] of endpoints)if(paths.has(path)){
   routes.push(url);for(const p of paths)if(p!==path)related.add(p);
  }
  const category=[
   [/package.*json|requirements|go\.mod|pom.xml/i,'Dependencies','Reinstall in a disposable environment and run the test suite.'],
   [/auth|login|session|permissions/i,'Access','Test signed-out, owner and second-account behavior.'],
   [/model|migration|schema|\.sql$/i,'Storage','Inspect queries and test migrations on a disposable database.'],
   [/\.css$|\.html$|tsx|jsx|component/i,'Interface','Check responsive layout, keyboard use and empty states.'],
   [/controller|routes?|api|server/i,'API','Check requests, error handling and linked clients.']
  ].find(([re])=>re.test(path));
  if(previous&&category?.[1]==='Dependencies'){
   const a=deps(previous,path),b=deps(files,path);
   for(const name of new Set([...Object.keys(a),...Object.keys(b)])){
    if(a[name]!==b[name]&&/^[\w@./-]+$/.test(name)&&[a[name],b[name]].every(v=>v===undefined||typeof v==='string'&&/^[\d.~^*+-]+$/.test(v)))
     versions.push(name+' '+(a[name]??'new')+' → '+(b[name]??'removed'));
   }
  }
  const tests=[...related].filter(p=>/(^|[./_-])(tests?|spec|check)([./_-]|$)/i.test(p));
  return {path,kind,tests,category:category?.[1]??(routes.length?'API':'Other'),routes:routes.slice(0,20),versions,
   check:kind==='Removed'?'Check old importers for broken references.':category?.[2]??reason??'Review behavior and related tests.',
   related:[...related].slice(0,30),unknown:graph.unknown.get(path)?.length??0};
 });
}
export function plan(goal,graph){
 const base=[...impact(graph,goal).keys()].slice(0,4);
 const steps=[];
 if(/cart|store|persist|database|save|record|history|order/i.test(goal))steps.push(['Database change','Persist the required state','Restart preserves valid data and rejects invalid records.']);
 if(/login|sign.in|account|private|auth|permission/i.test(goal))steps.push(['Add feature','Enforce account access','A second account cannot read or change this data.']);
 steps.push(['Add feature','Implement the core behavior','Show a successful example and handle invalid inputs.']);
 if(/cart|page|ui\b|screen|form|display|dashboard|button/i.test(goal))steps.push(['Improve UI','Connect the interface','Verify keyboard interaction, narrow screens and empty states.']);
 steps.push(['Write tests','Cover the workflow','Run positive, negative and regression checks.']);
 return {base,tasks:steps.map(([,title,check])=>({id:crypto.randomUUID(),title,check,state:'Planned',evidence:''}))};
}
export function resume(record,hashes){
 const delta=compare(record.hashes,hashes);
 return {...record,tasks:record.tasks.map(t=>delta.changes.length&&t.state==='Completed'?{...t,state:'Ready for verification',evidence:''}:t)};
}
