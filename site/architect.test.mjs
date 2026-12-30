import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createCatalog} from '../catalog/engine.mjs';
import {sourcePaths,composeProject} from '../catalog/compose.mjs';
import {agents,parseBlueprint} from '../catalog/blueprint.mjs';
import {recommendProject,parseProjectBrief} from '../catalog/recommend-project.mjs';
import {describe,planWork,newRow,buildPlan,validatePlan} from './architect.mjs';
import {reviewProject,describeBaseline,stampProject} from './project-version.mjs';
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
  assert.equal(catalog.templates.length,74);
  const presets=catalog.templates.flatMap(t=>t.configurations);
  assert.equal(presets.length,128);
  assert.equal(catalog.features.length,18);
  assert.equal(presets.filter(c=>c.features.length).length,47);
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
    c=>c.features[0].requires.push(c.features[0].provides[0]),
    c=>c.features[0].migrations.push('absent.sql'),
    c=>c.features.find(f=>f.id==='deadlines').files.push({source:'bad',output:'practice/server.mjs'}),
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
test('at least 90% top-three fit across 200 frozen briefs and hard constraints',t=>{
  const cases=read('tests/fit-cases.txt').trim().split(/\r?\n/);
  assert.equal(cases.length,200);
  const misses=[];
  for(const row of cases){
    const [id,text]=row.split('|');
    const {requirements,setup}=parseProjectBrief(text);
    if(!recommendProject(catalog,requirements,setup).suggestions.some(s=>s.template.id===id))misses.push(id);
  }
  t.diagnostic('Top-three matches '+(cases.length-misses.length)+'/200. Missed '+misses.join(', '));
  assert.ok(misses.length<=20);
  assert.equal(recommendProject(catalog,['Study planner'],{deployment:'conflict'}).eligible.length,0);
});

test('every preset and agent profile round-trips a Studio plan with memory',async()=>{
 const {defaults,integrate,ready}=await import('./studio.mjs');
 for(const t of catalog.templates)for(const c of t.configurations)for(const [agent,guide] of Object.entries(agents)){
   const input={...plan,schemaVersion:2,configuration:c.id,studio:{...defaults,assignments:{'step-1':'Pat'}},agent,setup:{},
     requirements:[newRow('Add color picker'),{...newRow('Persist color picker'),afterPrevious:true}]};
   const {files,manifest,team}=await buildPlan(catalog,input,prepare);
   const restored=inspectArchive(archiveProject(files));
   for(const p of ['CHANGE_SUMMARY.md','VERIFICATION_REPORT.json','DECISIONS.md','PROJECT_MEMORY.md','NEXT_TASK.md','CONTEXT_MANIFEST.json',guide])assert.ok(restored.has(p));
   assert.equal(parseBlueprint(files.get('BLUEPRINT.json')).configuration,c.id);
   assert.equal(JSON.parse(files.get('VERIFICATION_REPORT.json')).status,'pending');
   assert.match(files.get(guide),/CHANGE_SUMMARY.md/);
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

test('negative constraints, permission boundaries and ambiguity survive matching',async()=>{
 const {analyzeBrief}=await import('./studio.mjs');
 const rows=describe('Students can approve requests. Students cannot approve requests. Prefer SQLite. Optional reports').requirements;
 assert.ok(analyzeBrief(rows).Questions.some(q=>q.includes('conflicting permission')));
 assert.equal(rows[2].priority,'preferred');
 for(const [text,key,value] of [['avoid PostgreSQL','database','sqlite'],['no Docker','deployment','local'],['without login','auth','anonymous'],['exclude SQLite','database','postgres']]){
   const {requirements,setup}=parseProjectBrief('Study planner. '+text);
   const {eligible}=recommendProject(catalog,requirements,setup);
   assert.ok(eligible.length&&eligible.every(r=>r.traits[key]===value));
 }
 for(const text of ['No Docker. Require Docker.','No SQLite. Require SQLite.','No login. Require accounts.']){
   const {requirements,setup}=parseProjectBrief(text);
   assert.equal(recommendProject(catalog,requirements,setup).eligible.length,0);
 }
 assert.ok(recommendProject(catalog,['Study planner without calendar export'],{}).eligible.every(r=>!r.features.some(f=>f.id==='calendar')));
});

test('read-only diagnostics compare dependencies, runtime, imports and declarations',async()=>{
 const {projectHealth}=await import('./health.mjs');
 const files=prepare('practice-local');
 const current={files:new Map(files)};
 const pkg=JSON.parse(files.get('package.json'));
 pkg.engines={node:'12'};pkg.dependencies.express='1.2.3';
 files.set('package.json',JSON.stringify(pkg));files.set('test.mjs',"import './gone.mjs'");
 const h=projectHealth({files,current});
 assert.match(h.repair,/gone.mjs/);assert.match(h.repair,/Lock mismatch for express/);assert.match(h.repair,/Node version/);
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

test('300 additional matrix cases for scope changes, ambiguity and impossible constraints',()=>{
 const briefs=read('tests/fit-cases.txt').trim().split(/\r?\n/).slice(0,100);
 for(const line of briefs){
  const [id,text]=line.split('|');
  const {requirements,setup}=parseProjectBrief(text);
  const match=recommendProject(catalog,requirements,setup).suggestions.find(s=>s.template.id===id);
  assert.ok(match,text);
  assert.notEqual(recommendProject(catalog,[...requirements,'Unspecified quantum teleporter'],setup).eligible.find(s=>s.template.id===id).requirementsCovered.at(-1).status,'included');
  assert.equal(recommendProject(catalog,requirements,{...setup,database:'conflict'}).eligible.length,0);
  assert.ok(recommendProject(catalog,[...requirements,'Should we include more?'],setup).eligible.some(s=>s.template.id===id));
 }
});

test('Studio 2 upgrades preserve local changes in ten report projects',async()=>{
 const {compareUpgrade,applyUpgrade}=await import('./project-version.mjs');
 const prior=JSON.parse(read('site/baselines/catalog-4e58df9.json'));
 const pilots=prior.entries.filter(p=>p.hashes['features/panel.tsx']).slice(0,10);
 assert.equal(pilots.length,10);
 for(const base of pilots){
  const target=await describeBaseline(prepare(base.project.configuration));
  const local=await stampProject(target.files);
  const manifest=JSON.parse(local.get('project.json'));
  local.set('project.json',JSON.stringify({...manifest,baselineId:base.baselineId,files:base.hashes}));
  local.set('features/panel.tsx','// keep local work');
  local.set('notes.md','local file');
  const review=await reviewProject(local,[base,target]);
  const changes=compareUpgrade(review,target);
  assert.ok(changes.some(c=>c.path==='features/panel.tsx'&&c.status==='conflict'));
  await assert.rejects(applyUpgrade(local,target,changes,new Map()));
  const output=await applyUpgrade(local,target,changes,new Map(changes.map(c=>[c.path,'local'])));
  assert.equal(output.get('features/panel.tsx'),'// keep local work');
  assert.equal(output.get('notes.md'),'local file');
 }
});

test('catalog compression preserves every manifest field',async()=>{
 const {packCatalog,unpackCatalog}=await import('./catalog-pack.mjs');
 const packed=packCatalog(structuredClone(raw));
 assert.deepEqual(unpackCatalog(JSON.parse(JSON.stringify(packed))),raw);
});


import {modes,worksheet,compareRuns,summarize} from './evidence.mjs';
test('only compares matched four-mode runs and never double-counts cached input',()=>{
  const rows=modes.map((mode,i)=>({pair:'trial',mode,task:'print',model:'M',agent:'A',environment:'Node',checks:'week',
    passed:true,input:1000-i*100,output:100,cached:200,retries:0,seconds:60}));
  const report=compareRuns(JSON.stringify(rows));
  assert.equal(report.groups,1);
  assert.equal(report.metrics[3].total,800);
  assert.equal(report.metrics[3].change,'-27.3');
  const csv=[worksheet.split('\n')[0],...rows.map(r=>Object.values(r).join(','))].join('\r\n');
  assert.deepEqual(compareRuns(csv),report);
  assert.equal(compareRuns(csv.replace(',200,',',,')).metrics[0].cached,null);
  const two=compareRuns(JSON.stringify([...rows,...rows.map(r=>({...r,pair:'second',cached:null}))]));
  assert.equal(two.groups,2);
  assert.equal(two.metrics[2].total,1800);
  assert.equal(two.metrics[2].cached,null);
  for(const change of [{mode:'starter'},{model:'B'},{environment:'other'},{agent:'other'},{checks:'other'},{task:'other'},
      {pair:'other'},{input:0},{cached:1001},{seconds:-1},{passed:false},{retries:1.1},{extra:1}]){
    assert.throws(()=>compareRuns(JSON.stringify([{...rows[0],...change},...rows.slice(1)])));
  }
  const repair={...rows[0],mode:'repair',retries:2};
  assert.equal(compareRuns(JSON.stringify([...rows,repair])).metrics[4].retries,2);
  assert.throws(()=>compareRuns(JSON.stringify([...rows,repair,...rows.map(r=>({...r,pair:'second'}))])));
  assert.throws(()=>compareRuns(worksheet));
  assert.throws(()=>compareRuns(csv+' '.repeat(65536)));
});
test('benchmark summaries reproduce the published fixture and handle empty or odd filters',()=>{
  const report=JSON.parse(read('site/public/context-benchmark.json'));
  assert.deepEqual(summarize(report.cases),{median:report.median,coverage:report.coverage,within:report.withinBudget});
  assert.equal(summarize([]),null);
  assert.equal(summarize(report.cases.slice(0,1)).median,report.cases[0].reduction);
});


test('every preset has a self-contained first run guide and a real file map',async()=>{
 for(const template of catalog.templates)for(const preset of template.configurations){
   const files=await prepare(preset.id,[]);
   const index=JSON.parse(files.get('CONTEXT_INDEX.json'));
   for(const key of ['overview','memory','architecture','next','remaining','guide'])assert.ok(files.has(index[key]),preset.id);
   assert.match(files.get('PROJECT.md'),/No ready changes/);
 }
 for(const [agent,guide] of Object.entries(agents)){
   const {files}=await buildPlan(catalog,{...plan,agent},prepare);
   const index=JSON.parse(files.get('CONTEXT_INDEX.json'));
   assert.equal(index.guide,guide);assert.equal(index.agent,agent);
   assert.equal(index.tasks[0].status,'ready');
   for(const task of index.tasks)for(const path of [task.path,...task.sources])assert.ok(files.has(path));
 }
});


test('every configuration produces a focused task with working evidence and setup instructions',async()=>{
 const {reviewContext}=await import('../catalog/handoff.mjs');
 for(const template of catalog.templates){
  assert.ok(template.presentation?.demo,template.id);
  for(const {id} of template.configurations){
   const resolved=catalog.resolve(id);
   const [area]=reviewContext(resolved);
   const files=prepare(id,[{id:'one',text:'Add a simple customer filter.',area:area.id,checks:['Clear the filter.']}]);
   const index=JSON.parse(files.get('CONTEXT_INDEX.json'));
   const [entry]=index.tasks;
   assert.equal(entry.status,'ready',id);
   assert.ok(entry.sources.some(p=>p.startsWith('tests/')),id);
   assert.ok(entry.sources.some(p=>!p.startsWith('tests/')),id);
   for(const p of entry.sources){
    assert.ok(files.has(p),id+' '+p);
    assert.ok(files.get(entry.path).includes(p),id+' '+p);
   }
   for(const cmd of ['build','test','verify'])assert.ok(JSON.parse(files.get('package.json')).scripts[cmd],id+' '+cmd);
   assert.ok(files.get('README.md').includes('npm ci'),id);
  }
 }
});

import {suggest,changes} from './compose-options.mjs';
import {contextOptions} from './context20.mjs';

test('feature proposals stay in the selected family and explain replacements',()=>{
  for(const t of catalog.templates)for(const c of t.configurations){
    const docs=prepare(c.id);
    assert.ok(docs.get('ACCEPTANCE_CRITERIA.md').includes('verify'));
    for(const f of catalog.features){
      const ref=f.id+'@'+f.version;
      const match=suggest(t.configurations,c,ref);
      if(!match)continue;
      assert.equal(catalog.resolve(match.c.id).template.id,t.id);
      assert.notEqual(c.features.includes(ref),match.c.features.includes(ref));
      assert.deepEqual(match.removed,c.features.filter(k=>!match.c.features.includes(k)));
    }
  }
  const {template,configuration}=catalog.resolve('study-planner-local-calendar');
  const match=suggest(template.configurations,configuration,'saved-views@1.0.0');
  assert.deepEqual(match.removed,[]);
  assert.equal(match.c.id,'study-planner-local-calendar-saved-views');
  const diff=changes(prepare(configuration.id),prepare(match.c.id));
  assert.ok(diff.some(([,state,p])=>state==='Added'&&p==='features/saved-views.mjs'));
  const other=suggest(template.configurations,match.c,'reporting@1.0.0');
  assert.deepEqual(other.removed,['saved-views@1.0.0']);
});

test('review packets distinguish references, excerpt ranges, memory and eligible source',()=>{
  const files=prepare('study-planner-local');
  const path='study-planner/server.mjs';
  const [ref,selected,excerpt,continued,all]=contextOptions(files,[path],[path,'features/check.mjs'].filter(p=>files.has(p)),'Tests','Cursor');
  assert.ok(ref.startsWith('Cursor')&&ref.includes(path)&&!ref.includes(files.get(path)));
  assert.ok(selected.includes(files.get(path))&&all.includes(files.get(path)));
  assert.ok(excerpt.includes('Excerpt '+path+' lines '));
  assert.ok(continued.includes(files.get('PROJECT_MEMORY.md')));
});

test('Studio 19 presets with feature panels retain a trusted upgrade baseline',async()=>{
  const snapshot=JSON.parse(read('site/baselines/catalog-265451d.json'));
  assert.equal(snapshot.entries.length,42);
  for(const entry of snapshot.entries){
    const previous=await catalogBaseline({schemaVersion:2,baselineId:entry.baselineId});
    assert.equal(previous.project.configuration,entry.project.configuration);
    const target=await describeBaseline(prepare(entry.project.configuration));
    assert.notEqual(target.baselineId,entry.baselineId);
  }
});

test('both platform palettes provide readable copy, actions and control outlines',()=>{
  const css=read('site/system.css');
  function luminance(hex){
    const rgb=hex.match(/../g).map(n=>parseInt(n,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  }
  const themes=[...css.matchAll(/:root(?:\[data-mode=night\])?\s*\{([^}]+)\}/g)];
  assert.equal(themes.length,2);
  for(const [,body] of themes){
    const colors=Object.fromEntries([...body.matchAll(/--([a-z-]+):#([\da-f]{6})/g)].map(([,key,hex])=>[key,luminance(hex)]));
    function check(a,b,minimum=4.5){
      const [high,low]=[colors[a],colors[b]].sort((x,y)=>y-x);
      assert.ok((high+.05)/(low+.05)>=minimum,a+' on '+b);
    }
    for(const bg of ['page','panel','panel-raised']){
      for(const fg of ['text','muted','accent','danger','warning','notice'])check(fg,bg);
      check('control-line',bg,3);
    }
    check('accent-ink','action');check('accent-ink','accent-hover');check('accent','accent-soft');
  }
});
