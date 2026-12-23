import {mismatches} from './coverage.mjs';
import {inventory} from './task-review.mjs';
import {z} from 'zod';
import {sha256} from './project-version.mjs';
import {eligible} from './portable.mjs';

const note=z.string().max(800);
const digest=z.string().regex(/^[a-f0-9]{64}$/);
export const checkpoint=z.strictObject({
 version:z.literal(1),hashes:inventory.optional(),key:z.string().min(1).max(700),time:z.number().int().nonnegative(),
 name:z.string().min(1).max(80),fingerprint:digest,progress:note,decisions:note,issues:note,next:note,
 mode:z.enum(['Hackathon','Academic','Portfolio']),hours:z.enum(['6','12','24','48']),
 team:note,verification:z.enum(['Unverified','Failed','Passed','Stale','Invalid'])
});

export async function fingerprint(files){
 const extra=[...files.keys()].filter(p=>/^(?:requirements\.txt|go\.sum|package(?:-lock)?\.json|verify\.py|Dockerfile)$/.test(p));
 const entries=await Promise.all([...eligible(files),...extra].sort().map(async p=>[p,await sha256(files.get(p))]));
 return sha256(JSON.stringify(entries));
}

export async function readChecks(kit,files,bytes){
 if(!kit||!bytes)return 'Unverified';
 if(bytes.length>131072)throw Error('Report too large.');
 const report=z.strictObject({
  version:z.union([z.literal(2),z.literal(3)]),kit:z.literal(kit.id),hashes:z.record(z.string(),digest),
  checks:z.array(z.strictObject({name:z.string(),passed:z.boolean()})).min(1)
 }).parse(JSON.parse(new TextDecoder().decode(bytes)));
 const expected=kit.test.split('\n').filter(cmd=>!cmd.startsWith('docker '));
 if(report.checks.some((x,i)=>x.name!==expected[i]))throw Error('Unexpected checks.');

 if(report.version===3){
  if((await mismatches(files,report.hashes)).length)return 'Stale';
 }else{
 for(const path of kit.files){
  if(!files.has(path)||await sha256(files.get(path))!==report.hashes[path])return 'Stale';
 }
 if(eligible(files).some(path=>!kit.files.includes(path)))return 'Stale';
 }
 if(report.checks.some(x=>!x.passed))return 'Failed';
 return report.checks.length===expected.length?'Passed':'Unverified';
}

// Explicit device-local snapshots. Each transaction reads the latest list before replacing it.
export function snapshots(key,update){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('starter-kit-history',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('versions');
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Storage blocked'));
  request.onsuccess=()=>{
   const db=request.result;
   const tx=db.transaction('versions',update?'readwrite':'readonly');
   const store=tx.objectStore('versions'), read=store.get(key);
   let result;
   read.onsuccess=()=>{
    try{
     const old=z.array(checkpoint).max(20).parse(read.result??[]);
     result=update?update(old):old;
     if(update)result.length?store.put(result,key):store.delete(key);
    }catch{tx.abort()}
   };
   tx.oncomplete=()=>{db.close();resolve(result)};
   tx.onabort=()=>{db.close();reject(Error('Storage unavailable'))};
  };
 });
}

export function historyKeys(prefix){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('starter-kit-history',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('versions');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   const keys=db.transaction('versions').objectStore('versions').getAllKeys();
   keys.onsuccess=()=>resolve(keys.result.filter(k=>k===prefix.split('|')[0]||k.startsWith(prefix)));
   keys.onerror=()=>reject(keys.error);
   db.close();
  };
 });
}
export function documentation(entry,kit,files){
 const {name,progress,issues,next,decisions,team,hours,mode,verification}=entry;
 const block=value=>value.trim().split('\n').map(x=>'    '+x).join('\n');
 const plan=mode==='Hackathon'?'Show one end-to-end demo. Cut optional features first.':
   mode==='Academic'?'Describe constraints, methodology, results and limitations.':
   'Demonstrate a user outcome and explain your own changes.';
 const source=eligible(files);
 const modules=source.filter(p=>/server|app\.|main\.|Desk\.|client|index\.|schema|database/.test(p));
 const tests=source.filter(p=>/test|check/i.test(p));
 return new Map([
  ['docs/PROJECT.md',['# Project',block(name),kit?.description??entry.key,'## Progress',block(progress),'## Next change',block(next),'## Risks',block(issues)].join('\n\n')],
  ['docs/ARCHITECTURE.md',['# Architecture',kit?.design??'Review the selected configuration and README.md.',
    '~~~mermaid','flowchart LR','  Operator --> Application',...(kit?.storage?['  Application --> Storage']:[]),'~~~',
    kit?.stack??entry.key,kit?.storage??'','## Entry points and data files to inspect',block((modules.length?modules:source).join('\n')),'## Decisions',block(decisions)].join('\n')],
  ['docs/VERIFICATION.md',['# Local evidence',verification+' (self-reported, not a certification)',kit?.runtime??'See README.md',kit?.test??'Use the documented checks in README.md.',kit?.sample??'Run the README workflow.',block(tests.join('\n'))].join('\n\n')],
  ['docs/PRESENTATION.md',['# '+mode+' · '+hours+' hours',plan,'## Roles',block(team),'## Demonstration',kit?.sample??'Run the first workflow in README.md.',
    '## Walkthrough','Explain the user need, demonstrate a normal case and a failure, then show evidence.', '## Interview questions','Which code was reused? Which decision did you change? What would fail at higher volume?',block(decisions)].join('\n\n')]
 ]);
}
