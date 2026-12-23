import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additions,planUpgrade,finishUpgrade} from './feature-upgrade.mjs';
import {describeBaseline,reviewProject,stampProject,generatedPath} from './project-version.mjs';
import {archiveProject} from './archive.mjs';
import {inspectArchive} from './project-import.mjs';
import {inputTokens} from './tokenizer.mjs';
const read=p=>readFileSync(p,'utf8').replaceAll('\r','');
import {createCatalog} from '../catalog/engine.mjs';import {composeProject,sourcePaths} from '../catalog/compose.mjs';
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json'))),sources=Object.fromEntries(sourcePaths(catalog).map(p=>[p,read(p)]));const make=id=>composeProject(catalog,sources,id,{tasks:[]});
const presets=new Map();
function prepare(id){
 if(!presets.has(id))presets.set(id,make(id));
 return presets.get(id);
}
async function open(id,edit=()=>{}){
 const files=await stampProject(prepare(id));
 edit(files);
 return {files,...await reviewProject(files,[await describeBaseline(prepare(id))])};
}
const start='study-planner-local',end=start+'-calendar';
test('all additive edges match the clean runnable source and can reopen',async()=>{
 let count=0;
 for(const t of catalog.templates)for(const {id} of t.configurations){
  for(const {id:to} of additions(catalog,id)){
   count++;
   assert.ok(!additions(catalog,to).some(x=>x.id===id));
   const plan=await planUpgrade(catalog,await open(id),to,prepare);
   const output=await finishUpgrade(plan);
   for(const [path,s] of prepare(to))if(!generatedPath(path))assert.ok(output.get(path)===s,id+' '+path);
   const files=inspectArchive(archiveProject(output));
   const next=await reviewProject(files,[await describeBaseline(prepare(to))]);
   assert.ok(next.baseline);
   assert.ok(!next.changes.some(c=>/\.(mjs|tsx|ts)$/.test(c.path)));
   assert.match(output.get('NEXT_TASK.md'),/PROJECT.md/);
   assert.ok(plan.choice.added.length);
  }
 }
 assert.equal(count,61);
});
test('keep app changes through two upgrades, reset test evidence',async()=>{
 let project=await open(start,files=>{
  for(const p of ['study-planner/client.tsx','study-planner/server.mjs','AGENTS.md'])files.set(p,'// branded\n'+files.get(p));
  files.set('notes.txt','mine');files.set('verification.json','old');
 });
 for(const to of [end,end+'-reporting']){
  const plan=await planUpgrade(catalog,project,to,prepare);
  const files=await finishUpgrade(plan);
  assert.ok(!files.has('verification.json'));
  assert.equal(files.get('notes.txt'),'mine');
  for(const p of ['study-planner/client.tsx','study-planner/server.mjs','AGENTS.md'])assert.match(files.get(p),/branded/);
  project={files,...await reviewProject(files,[await describeBaseline(prepare(to))])};
 }
 await assert.rejects(planUpgrade(catalog,project,start,prepare));
});
test('refuse collisions, unrecognized baselines, private files and unresolved conflicts',async()=>{
 for(const p of ['Features/calendar.mjs','features','.env']){
  await assert.rejects(planUpgrade(catalog,await open(start,f=>f.set(p,'local')),end,prepare));
 }
 await assert.rejects(planUpgrade(catalog,{...await open(start),baseline:null},end,prepare));
 const project=await open(start,f=>{
  f.set('features/calendar.mjs','existing');
  f.delete('study-planner/client.tsx');
  f.set('study-planner/server.mjs','manual');
 });
 const plan=await planUpgrade(catalog,project,end,prepare);
 await assert.rejects(finishUpgrade(plan),/Review/);
 const choices=new Map(plan.rows.filter(r=>r.status==='Conflict').map(r=>[r.path,'replace']));
 assert.equal(choices.size,3);
 choices.set('study-planner/server.mjs',{text:'merged'});
 const files=await finishUpgrade(plan,choices);
 assert.equal(files.get('study-planner/server.mjs'),'merged');
 assert.equal(files.get('upgrade-backups/1/features/calendar.mjs.txt'),'existing');
 assert.equal(project.files.get('features/calendar.mjs'),'existing');
});
test('compare supplied input only, without running an agent',async()=>{
 for(const {id} of additions(catalog,start)){
  const plan=await planUpgrade(catalog,await open(start),id,prepare);
  const files=await finishUpgrade(plan);
  const scratch='Build a React study planner with persistence and '+plan.choice.added.map(f=>f.label).join(', ')+'. Test the workflow.';
  const manual=scratch+' Extend the following source:\n'+['study-planner/client.tsx','study-planner/server.mjs'].map(p=>plan.base.get(p)).join('\n');
  const focused=files.get('NEXT_TASK.md');
  console.log(id,{scratch:inputTokens(scratch),manual:inputTokens(manual),focused:inputTokens(focused)});
  assert.ok(inputTokens(focused)<inputTokens(manual));
 }
});
