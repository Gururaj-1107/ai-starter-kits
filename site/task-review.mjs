import {z} from 'zod';
import {isSafeProjectPath} from '../catalog/schema.mjs';
import {sha256} from './project-version.mjs';
import {privateProjectPath} from './project-import.mjs';

const tracked=p=>isSafeProjectPath(p)&&!privateProjectPath(p)&&!['verification.json','TASK_BASELINE.json','STARTER_BASELINE.json'].includes(p);
const path=z.string().max(500).refine(tracked);
export const inventory=z.record(path,z.string().regex(/^[0-9a-f]{64}$/)).refine(h=>Object.keys(h).length>0&&Object.keys(h).length<=1000);
const legacy=z.strictObject({version:z.literal(1),key:z.string().min(1).max(120),task:z.string().max(450),
 acceptance:z.string().max(450),paths:z.array(path).max(1000),hashes:inventory});
export const baseline=z.union([legacy,legacy.extend({version:z.literal(2),projectId:z.uuid(),root:z.string().max(500),included:z.array(path).max(1000)})]);
export const identity=o=>o.standalone?.kit.id??o.project?.configuration??'external';
export const storageKey=o=>identity(o)+'|'+(o.root??'')+'|'+o.projectId;
export async function snapshot(files){
 return Object.fromEntries(await Promise.all([...files.keys()].filter(tracked).sort().map(async p=>[p,await sha256(files.get(p))])));
}
export function compare(before,now,scope=[]){
 const changes=[];
 let unchanged=0;
 for(const path of new Set([...Object.keys(before),...Object.keys(now)])){
  if(!tracked(path))continue;
  if(Object.hasOwn(before,path)&&Object.hasOwn(now,path)&&before[path]===now[path]){unchanged++;continue}
  const kind=!Object.hasOwn(before,path)?'Added':!Object.hasOwn(now,path)?'Removed':'Modified';
  const reason=[
   [/auth|login|permission|session/i,'Review identity and permission boundaries'],
   [/package.*json|requirements|go\.(mod|sum)|pom\.xml/,'Check dependency changes before installing'],
   [/schema|migration|\.sql$/i,'Check migrations against a disposable database'],
   [/config|docker|compose|\.properties$|\.ya?ml$/i,'Check environment and deployment settings'],
   [/(^|\/)(main|index|server|app|application)\./i,'Check application startup']
  ].find(([re])=>re.test(path))?.[1];
  changes.push({path,kind,reason,outside:!!scope.length&&!scope.includes(path)});
 }
 return {changes:changes.sort((a,b)=>Number(b.outside)-Number(a.outside)||Number(!!b.reason)-Number(!!a.reason)||a.path.localeCompare(b.path)),unchanged};
}
