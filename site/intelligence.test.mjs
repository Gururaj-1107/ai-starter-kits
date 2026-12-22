import assert from 'node:assert/strict';
import test from 'node:test';
import {copyFileSync,cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {analyze,recommendFiles} from './analysis.mjs';
import {verifyEvidence} from './workspace-review.mjs';
import {createCheckpoint,restoreCheckpoint} from './resume-review.mjs';
import {createCatalog} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
import {describeBaseline,compareUpgrade,applyUpgrade,reviewProject,stampProject} from './project-version.mjs';
import {historicalBaseline} from './pilot-baselines.mjs';

const read=p=>readFileSync(p,'utf8');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(catalog).map(p=>[p,read(p)]));
test('imports, cycles, routes, changes, limitations and private files',()=>{
  const graph=analyze(new Map([['server.ts',"export * from './shared'; app.get('/api/items', read); import(other)"],
    ['shared.ts',"import './server';"],['.env','PRIVATE'],['invalid.ts','const :;'],['secrets.ts','hidden']]),['shared.ts']);
  assert.equal(graph.nodes.length,3);
  assert.deepEqual(graph.nodes.find(n=>n.path==='server.ts').routes,['get /api/items']);
  assert.ok(graph.affected.includes('server.ts'));
  assert.equal(graph.warnings.length,2);
  assert.equal(recommendFiles(graph,'items',{},'Minimal').selected[0].path,'server.ts');
  assert.deepEqual(recommendFiles(graph,'items',{},'Custom').selected,[]);
});
test('checkpoints with decisions and verification reports expire on edits',async()=>{
  const files=await stampProject(composeProject(catalog,sources,'tracker-local'));
  const baseline=await describeBaseline(files);
  const {configuration,template}=baseline.project;
  const opened={files,baseline,project:baseline.project,changes:[]};
  const draft=await createCheckpoint(opened,{task:'Change filter',checks:[],area:'',budget:2000,decisions:'Keep SQLite'},[]);
  assert.equal(draft.schemaVersion,3);
  assert.equal((await restoreCheckpoint(opened,JSON.stringify(draft))).draft.decisions,'Keep SQLite');
  const hashes={...baseline.hashes};
  delete hashes['.env.example'];
  const report={configuration,template,hashes,time:new Date().toISOString(),version:1,checks:{doctor:'pass',build:'pass',test:'pass'}};
  const check=()=>verifyEvidence(opened,JSON.stringify(report));
  assert.equal((await check()).stale,false);
  files.set('tracker/server.mjs','// edited');
  assert.equal((await check()).stale,true);
  report.configuration='other';
  await assert.rejects(check);
});
for(const id of ['tracker-local','inventory-docker-auth','study-planner-local','csv-review-local','approvals-local-auth','lending-docker-auth']){
  test('upgrade and retain local edits: '+id,async()=>{
    const old=await historicalBaseline(id);
    const target=await describeBaseline(composeProject(catalog,sources,id));
    const files=await stampProject(old.files);
    files.set('README.md','Local notes');
    const review=await reviewProject(files,[old]);
    const changes=compareUpgrade(review,target);
    assert.ok(changes.some(c=>c.path==='README.md'&&c.status==='conflict'));
    await assert.rejects(applyUpgrade(files,target,changes,new Map()));
    const upgraded=await applyUpgrade(files,target,changes,new Map([['README.md','local']]));
    assert.equal(upgraded.get('README.md'),'Local notes');
    assert.ok(upgraded.has('verify.mjs'));
    assert.equal((await reviewProject(upgraded,[target])).baseline.baselineId,target.baselineId);
  });
}

test('generated verification runs in a separate trusted project and imports without logs',async t=>{
  const {mkdtempSync,writeFileSync,rmSync,mkdirSync}=await import('node:fs');
  const {execFileSync}=await import('node:child_process');
  const {join,dirname}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const cwd=mkdtempSync(join(tmpdir(),'verify-script-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const files=composeProject(catalog,sources,'tracker-local');
  const pkg=JSON.parse(files.get('package.json'));
  for(const name of ['doctor','build','test'])pkg.scripts[name]='node -e "console.log(12345)"';
  files.set('package.json',JSON.stringify(pkg));
  const stamped=await stampProject(files);
  for(const [path,text] of stamped){
    mkdirSync(dirname(join(cwd,path)),{recursive:true});
    writeFileSync(join(cwd,path),text);
  }
  execFileSync(process.execPath,[process.env.npm_execpath,'run','verify'],{cwd});
  const report=read(join(cwd,'verification.json'));
  const baseline=await describeBaseline(files);
  const evidence=await verifyEvidence({project:baseline.project,files:stamped,baseline,changes:[]},report);
  assert.equal(evidence.stale,false);
  const {assess}=await import('./project-evidence.mjs');
  const opened={project:baseline.project,files:stamped,baseline,changes:[]};
  const bytes=new TextEncoder().encode(report);
  assert.equal((await assess(opened,bytes)).status,'Passed');
  assert.equal((await assess(opened)).status,'Unverified');
  assert.equal((await assess(opened,bytes.slice(0,12))).status,'Invalid');
  const expanded={...opened,files:new Map(stamped).set('extra.ts','export const x=1;'),changes:[{status:'added',path:'extra.ts'}]};
  assert.equal((await assess(expanded,bytes)).status,'Stale');
  writeFileSync(join(cwd,'extra.ts'),expanded.files.get('extra.ts'));
  execFileSync(process.execPath,[process.env.npm_execpath,'run','verify'],{cwd});
  const fresh=new TextEncoder().encode(read(join(cwd,'verification.json')));
  assert.equal((await assess(expanded,fresh)).status,'Passed');
  assert.equal((await assess(opened,fresh)).status,'Stale');
  const failed=JSON.parse(report);
  failed.checks.test='fail';
  assert.equal((await assess(opened,new TextEncoder().encode(JSON.stringify(failed)))).status,'Failed');
  assert.equal(evidence.checks.test,'pass');
  assert.ok(!report.includes('12345"'));
});

test('contributor CLI scaffolds both foundations without replacing existing work',t=>{
  for(const [stack,base] of [['sqlite','incident-status'],['postgres','feedback-roadmap']]){
    const cwd=mkdtempSync(join(tmpdir(),'starter-draft-'));
    t.after(()=>rmSync(cwd,{recursive:true,force:true}));
    mkdirSync(join(cwd,'catalog'));
    copyFileSync('catalog/catalog.json',join(cwd,'catalog/catalog.json'));
    cpSync(base,join(cwd,base),{recursive:true});
    const run=()=>execFileSync(process.execPath,[resolve('catalog/starter.mjs'),'create','example-kit',stack],{cwd,stdio:'pipe'});
    run();
    assert.equal(JSON.parse(read(join(cwd,'example-kit/draft.json'))).id,'example-kit');
    assert.match(read(join(cwd,'example-kit/server.mjs')),/example-kit/);
    assert.throws(run);
  }
});

for(const id of ['practice-local','hackathon-team-local','grant-tracker-local','construction-local','recruitment-docker-auth','restaurant-docker-auth']){
  test('upgrade PR 30 with custom file '+id,async()=>{
    const {catalogBaseline}=await import('./resume-review.mjs');
    const {default:old}=await import('./baselines/catalog-7d86929.json',{with:{type:'json'}});
    const entry=old.entries.find(e=>e.project.configuration===id);
    const source=await catalogBaseline({schemaVersion:2,baselineId:entry.baselineId});
    const target=await describeBaseline(composeProject(catalog,sources,id));
    const files=new Map(target.files);
    files.set('project.json',JSON.stringify({...entry.project,schemaVersion:2,baselineId:entry.baselineId,files:entry.hashes}));
    files.set('notes.md','My decisions');
    const review=await reviewProject(files,[source]);
    const changes=compareUpgrade(review,target);
    const result=await applyUpgrade(files,target,changes,new Map(changes.map(c=>[c.path,'upstream'])));
    assert.equal(result.get('notes.md'),'My decisions');
    assert.ok((await reviewProject(result,[target])).baseline);
  });
}

test('named functions can be scoped beyond the first excerpt without running code',async()=>{
 const {scopeFunctions}=await import('./analysis.mjs');
 const files=new Map([['lib.mjs','throw Error();'+ ' '.repeat(2000)+'function saveNote(){return 1}']]);
 const chosen=[{path:'lib.mjs',mode:'function'}];
 const value=scopeFunctions(files,chosen,'Debug saveNote').get('lib.mjs');
 assert.match(value,/return 1/);assert.doesNotMatch(value,/throw/);
 assert.throws(()=>scopeFunctions(files,chosen,'Unknown function'));
});

test('checkpoint comparison reports changed evidence and stale function references',async()=>{
 const {compareCheckpoints}=await import('./resume-review.mjs');
 const opened={files:new Map([['lib.mjs','function build(){}']])};
 const draft={task:'Refactor build',decisions:'Keep behavior',checks:[],budget:1000,area:''};
 const before=await createCheckpoint(opened,draft,[{path:'lib.mjs',mode:'function'}]);
 opened.files.set('lib.mjs','function build(){return true}');
 const after=await createCheckpoint(opened,{...draft,task:'Test build'},[{path:'lib.mjs',mode:'function'}]);
 assert.deepEqual(compareCheckpoints(before,after),['Changed task','Changed lib.mjs']);
 assert.equal((await restoreCheckpoint(opened,JSON.stringify(before))).stale.length,1);
});

test('clean exported hosts do not trigger repair prompts for conditional harness imports',async()=>{
 const {projectHealth}=await import('./health.mjs');
 const {createCatalog}=await import('../catalog/engine.mjs');
 const {sourcePaths,composeProject}=await import('../catalog/compose.mjs');
 const read=p=>readFileSync(p,'utf8');
 const c=createCatalog(JSON.parse(read('catalog/catalog.json')));
 const sources=Object.fromEntries(sourcePaths(c).map(p=>[p,read(p)]));
 for(const t of c.templates)for(const {id} of t.configurations){
   const files=composeProject(c,sources,id);
   assert.deepEqual(projectHealth({files,current:{files}}).problems,[],id);
 }
});

test('study reports separate simulations, assisted attempts and observed completions',async()=>{
 const {trialResults,stages}=await import('./trials.mjs');
 const record={kind:'Simulation',audience:'Developer',durations:Object.fromEntries(stages.map(k=>[k,110])),outcome:'Independent',blocker:'None',comprehension:'Clear',usage:null};
 const session={...record,kind:'Observed'};
 const r=trialResults([record,session,{...session,outcome:'Assisted',usage:3000}]);
 assert.equal(r.observed,2);assert.equal(r.independentWithin15Minutes,1);assert.equal(r.reportedUsageCount,1);
 assert.throws(()=>trialResults([{...session,email:'private'}]));
 assert.throws(()=>trialResults(Array(7).fill(record)));
 assert.throws(()=>trialResults([{...session,durations:{...session.durations,start:null}}]));
});

test('task references compare tracked changes only and flag unexpected edits',async()=>{
 const {snapshot,compare,baseline}=await import('./task-review.mjs');
 const before=await snapshot(new Map([['app.py','a'],['old.sql','b'],['.env','secret'],['README.md','notes']]));
 const after=await snapshot(new Map([['app.py','c'],['auth.py','b'],['keys.pem','private'],['README.md','notes']]));
 assert.equal(Object.keys(before).length,3);
 const ref=baseline.parse({version:1,key:'example',task:'Update app',acceptance:'Check sample',paths:['app.py'],hashes:before});
 const {changes,unchanged}=compare(ref.hashes,after,ref.paths);
 assert.equal(unchanged,1);
 assert.deepEqual(changes.map(c=>c.kind).sort(),['Added','Modified','Removed']);
 assert.ok(changes.filter(c=>c.outside&&c.reason).length===2);
 assert.throws(()=>baseline.parse({...ref,paths:['../secrets']}));
});

test('standalone verification accepts added sources only after rechecking and ignores private files',async()=>{
 const {assess}=await import('./project-evidence.mjs');
 const {snapshot}=await import('./task-review.mjs');
 const files=new Map([['app.py','x'],['new_test.py','x'],['.env','secret']]);
 const kit={id:'sample',test:'python test.py',files:['app.py']};
 const opened={standalone:{kit},files};
 const report={version:3,kit:kit.id,hashes:await snapshot(files),checks:[{name:kit.test,passed:true}]};
 const bytes=new TextEncoder().encode(JSON.stringify(report));
 assert.equal((await assess(opened,bytes)).status,'Passed');
 files.set('new_test.py','y');
 assert.equal((await assess(opened,bytes)).status,'Stale');
 files.delete('new_test.py');
 assert.equal((await assess(opened,bytes)).status,'Stale');
});

test('context selection preserves instructions, deduplicates identical blocks and bounds review',async()=>{
 const {analyzeSections,changedSymbols}=await import('./sections.mjs');
 const source='def update():\n    return 42';
 const files=new Map([['main.py',source],['other.py',source],['test.py','def test_update():\n    assert update()==42']]);
 const run=(limit,mode)=>analyzeSections(files,[...files.keys()],'update','Acceptance: test update\nReported checks · Failed',mode,[],limit,['main.py']);
 const result=run(2000,'Review');
 assert.ok(result.count<2000&&result.verification>0);
 assert.equal(result.packet.match(/def update/g).length,1);
 assert.ok(result.packet.startsWith('main.py'));
 assert.ok(run(2000,'Repair').packet.startsWith('test.py'));
 const tight=run(2,'Balanced');
 assert.ok(tight.count>2&&!tight.packet);
 assert.deepEqual(changedSymbols('main.py',source,source+'0'),['def update():']);
});

test('review mode prefers the changed declaration when an earlier ZIP is available',async()=>{
 const {analyzeSections}=await import('./sections.mjs');
 const old=new Map([['app.py','def keep():\n    return 1\n\ndef adjust():\n    return 1']]);
 const files=new Map([['app.py',old.get('app.py').slice(0,-1)+'2']]);
 const result=analyzeSections(files,['app.py'],'keep','Review','Review',[],2000,['app.py'],old);
 assert.match(result.packet,/def adjust/);
});
