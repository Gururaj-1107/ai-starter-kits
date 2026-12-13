import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createCatalog} from '../catalog/engine.mjs';
import {sourcePaths,composeProject} from '../catalog/compose.mjs';
import {agents,parseBlueprint} from '../catalog/blueprint.mjs';
import {recommendProject,parseProjectBrief} from '../catalog/recommend-project.mjs';
import {describe,planWork,newRow,buildPlan,validatePlan} from './architect.mjs';
import {reviewProject,describeBaseline} from './project-version.mjs';
import {deliveryStatus,readDelivery} from './delivery-plan.mjs';
import {compareUsage,usageExample} from './usage.mjs';
import {archiveProject} from './archive.mjs';
import {inspectArchive} from './project-import.mjs';
import {catalogBaseline} from './resume-review.mjs';

const read=path=>readFileSync(path,'utf8');
const raw=JSON.parse(read('catalog/catalog.json'));
const catalog=createCatalog(raw);
const sources=Object.fromEntries(sourcePaths(catalog).map(p=>[p,read(p)]));
const prepare=(id,tasks)=>composeProject(catalog,sources,id,{tasks});
const plan={schemaVersion:1,name:'<Study> $&',slug:'my-study',description:'</div><script>alert(1)</script>',theme:'Forest',
  dark:true,agent:'Codex',configuration:'study-planner-local-calendar-reporting',
  ...describe('Study planner for students. No Docker. Calendar export. CSV summary. Add printable reports.')};

test('all approved presets compose and feature graphs reject collisions and unregistered combinations',()=>{
  assert.equal(catalog.templates.length,54);
  const presets=catalog.templates.flatMap(t=>t.configurations);
  assert.equal(presets.length,79);
  assert.equal(presets.filter(c=>c.features.length).length,18);
  for(const {id} of presets){
    const files=prepare(id);
    for(const f of catalog.features)
      assert.equal(files.has(f.files[0].output),catalog.resolve(id).features.includes(f));
  }
  for(const mutate of [
    c=>c.features.push(c.features[0]),
    c=>c.features[0].requires.push('missing'),
    c=>c.features[0].conflicts.push('http-api'),
    c=>c.features[0].compatible.splice(0,1),
    c=>c.features[0].requires.push('calendar'),
    c=>c.features[0].migrations.push('absent.sql'),
    c=>c.features[0].files.push({source:'bad',output:'study-planner/server.mjs'}),
    c=>c.features[1].route=c.features[0].route,
    c=>c.templates[0].configurations[0].features=['calendar@1.0.0']
  ]){
    const copy=structuredClone(raw);mutate(copy);assert.throws(()=>createCatalog(copy));
  }
  assert.throws(()=>catalog.resolve('study-planner-local-activity'));
});
test('reviewed blueprint validates, exports exactly one agent guide and keeps the original baseline',async()=>{
  assert.equal(plan.audience,'students');
  for(const [agent,path] of Object.entries(agents)){
    const {files,graph,tasks}=await buildPlan(catalog,{...plan,agent},prepare);
    assert.ok(graph.Database.length&&graph.Requests.some(n=>n.name.includes('/api/features/calendar')));
    assert.equal(tasks.length,1);
    assert.equal(Object.values(agents).filter(p=>files.has(p)).length,1);
    assert.ok(files.get('prompts/task-1.md').includes(path));
    assert.ok(!files.get('index.html').includes('<script>alert'));
    assert.equal(JSON.parse(files.get('package-lock.json')).packages[''].name,plan.slug);
    assert.deepEqual(parseBlueprint(files.get('BLUEPRINT.json')),{...plan,agent});
    const zip=inspectArchive(archiveProject(files));
    const reviewed=await reviewProject(zip,[await describeBaseline(prepare(plan.configuration))]);
    assert.ok(reviewed.baseline);
    assert.ok(reviewed.changes.some(c=>c.path==='index.html'));
    assert.ok(!reviewed.changes.some(c=>c.path===path));
  }
  for(const bad of [{slug:'../escape'},{theme:'url(evil)'},{configuration:'invented'},{schemaVersion:2},{setup:{auth:'require:account'}},{agent:'Other'},{extra:'private'}])
    assert.throws(()=>validatePlan(catalog,{...plan,...bad}));
  assert.throws(()=>parseBlueprint(' '.repeat(25000)));
  const prior=JSON.parse(read('site/baselines/catalog-444a31c.json'));
  assert.equal(prior.entries.length,49);
  assert.ok(await catalogBaseline({schemaVersion:2,baselineId:prior.entries[0].baselineId}));
});
test('dependencies block follow-up tasks, excess work is visible, clarifications are never handed off',async()=>{
  const requirements=Array.from({length:11},(_,i)=>({...newRow('Implement view '+i),afterPrevious:true,decision:'build'}));
  requirements[0].priority='clarify';
  const {tasks,decisions}=planWork(catalog.resolve(plan.configuration),requirements);
  assert.equal(tasks.length,8);assert.equal(decisions[0].status,'Clarify');assert.equal(decisions[10].status,'Backlog');
  const {files}=await buildPlan(catalog,{...plan,requirements},prepare);
  const delivery=readDelivery(new TextEncoder().encode(files.get('DELIVERY_PLAN.json')),plan.configuration);
  assert.equal(deliveryStatus(delivery.tasks).get(tasks[1].id),'blocked');
});
test('recorded usage rejects failed runs, unpaired rows and changed conditions',()=>{
  assert.match(compareUsage(usageExample),/-53.7%/);
  for(const bad of [usageExample.replace('true','false'),usageExample.replace('Node24','unknown'),usageExample.replace('scratch','starter'),usageExample.replace('950','-1')])
    assert.throws(()=>compareUsage(bad));
});
test('at least 90% top-three fit across 120 frozen briefs and hard constraints',t=>{
  const cases=read('tests/fit-cases.txt').trim().split(/\r?\n/);
  assert.equal(cases.length,120);
  const misses=[];
  for(const row of cases){
    const [id,text]=row.split('|');
    const {requirements,setup}=parseProjectBrief(text);
    if(!recommendProject(catalog,requirements,setup).suggestions.some(s=>s.template.id===id))misses.push(id);
  }
  t.diagnostic('Top-three matches '+(cases.length-misses.length)+'/120. Missed '+misses.join(', '));
  assert.ok(misses.length<=12);
  assert.equal(recommendProject(catalog,['Study planner'],{deployment:'conflict'}).eligible.length,0);
});

test('AI Tools briefs resolve to their local app with no Docker or account requirement', () => {
  for (const [brief, id] of [
    ['AI resume analyzer for students', 'resume-analyzer'],
    ['Chat with PDF (RAG)', 'pdf-chat'],
    ['A private personal assistant for tasks and notes', 'personal-assistant'],
  ]) {
    const { requirements, setup } = parseProjectBrief(brief);
    const [first] = recommendProject(catalog, requirements, setup).suggestions;
    assert.equal(first.configuration.id, id + '-local');
    assert.equal(first.template.discovery.genre, 'AI Tools');
    assert.equal(first.traits.needsDocker, false);
    assert.equal(first.traits.auth, 'anonymous');
    assert.ok(first.capabilities.includes('local-generation'));
  }
});

test('every preset and agent profile round-trips a Studio plan with memory',async()=>{
 const {defaults,integrate,ready}=await import('./studio.mjs');
 for(const t of catalog.templates)for(const c of t.configurations)for(const [agent,guide] of Object.entries(agents)){
   const input={...plan,schemaVersion:2,configuration:c.id,studio:{...defaults,assignments:{'step-1':'Pat'}},agent,setup:{},
     requirements:[newRow('Add color picker'),{...newRow('Persist color picker'),afterPrevious:true}]};
   const {files,manifest,team}=await buildPlan(catalog,input,prepare);
   const restored=inspectArchive(archiveProject(files));
   for(const p of ['DECISIONS.md','PROJECT_MEMORY.md','NEXT_TASK.md','CONTEXT_MANIFEST.json',guide])assert.ok(restored.has(p));
   assert.equal(parseBlueprint(files.get('BLUEPRINT.json')).configuration,c.id);
   assert.equal(team[0].owner,'Pat');
   const report={version:1,planId:manifest.planId,tasks:[{id:'step-1',owner:'Pat',result:'passed',note:'Tested'}]};
   assert.equal(ready(team[1],{},team),false);
   assert.equal(ready(team[1],integrate({},report,manifest).changes,team),true);
   assert.throws(()=>integrate({}, {...report,planId:'bad'},manifest));
 }
});
test('health exports describe conflicts and omitted environment names without values',async()=>{
 const {projectHealth}=await import('./health.mjs');
 const h=projectHealth({files:new Map(),current:{files:new Map([['.env.example','PORT=DO_NOT_REPORT']])},upgrades:[{path:'migrations/v2.sql',status:'conflict'}]});
 assert.deepEqual(h.missing,['PORT']);assert.equal(h.conflicts.length,1);
 assert.ok(!JSON.stringify(h).includes('DO_NOT_REPORT'));
});
