import test from 'node:test';
import assert from 'node:assert/strict';
import {demoOld,demoNew,recover,matchSource,prioritize} from './recovery.mjs';
import {snapshot,compare} from './task-review.mjs';
import {inspectArchive} from './project-import.mjs';
import {measure} from './packet.mjs';
import {inspect} from './impact.mjs';
import {readFileSync} from 'node:fs';
import {createCatalog} from '../catalog/engine.mjs';
import {sourcePaths,composeProject} from '../catalog/compose.mjs';
import {stampProject,describeBaseline,reviewProject} from './project-version.mjs';
import {inspectKit,stampKit} from './portable.mjs';
import {kits} from '../kits/catalog.mjs';
import {buildKit} from '../kits/export.mjs';

const read=p=>readFileSync(p,'utf8').replaceAll('\r','');
const decode=(files,p)=>new TextDecoder().decode(files.get(p));
const base={files:demoNew,previous:demoOld,expected:await snapshot(demoOld),key:'external',
 choices:new Map([['src/auth.js','Restore']]),checks:{},evidence:'Passed'};

test('recovery keeps edited dashboard and restores owner boundaries, no source mutation',async()=>{
 const files=inspectArchive((await recover(base)).bytes);
 assert.equal(decode(files,'src/dashboard.js'),demoNew.get('src/dashboard.js'));
 assert.equal(decode(files,'src/auth.js'),demoOld.get('src/auth.js'));
 assert.match(demoNew.get('src/auth.js'),/true/);
 const report=JSON.parse(decode(files,'RECOVERY_REPORT.json'));
 assert.equal(report.status,'Stale');
 assert.ok(report.selfReported.every(r=>r.result==='Needs review'));
 assert.doesNotMatch(JSON.stringify(report),/export const/);
});
test('reject mismatched copies, unresolved access control, bad decisions, overlaps and private values',async()=>{
 await assert.rejects(matchSource(demoNew,base.expected));
 await assert.rejects(matchSource(new Map(demoOld).set('extra.txt',''),base.expected));
 await assert.rejects(recover({...base,choices:new Map()}),/Decide/);
 await assert.rejects(recover({...base,choices:new Map([['src/auth.js','Remove']])}),/Invalid/);
 await assert.rejects(recover({...base,files:new Map(demoNew).set('SRC/Auth.js','overlap')}),/duplicate|Decide/);
 await assert.rejects(recover({...base,files:new Map(demoNew).set('local.txt','API_KEY=example_value_123456')}),/credentials/);
});
test('scope recovery to nested roots, undo additions and deletions, retain binary and unrelated app bytes',async()=>{
 const previous=new Map([['a/old.js','orig'],['a/lib.js','lib'],['a/VERIFICATION_REPORT.json','superseded']]);
 const files=new Map([['a/lib.js','edited'],['a/new.js','new'],['b/file.bin',new Uint8Array([255,1])],
 ['a/.env','secret'],['a/db.sqlite','data'],['a/verification.json','stale']]);
 const {bytes}=await recover({...base,files,previous,expected:await snapshot(previous),root:'a/',
 choices:new Map([['a/old.js','Restore'],['a/new.js','Remove'],['a/VERIFICATION_REPORT.json','Restore']])});
 const result=inspectArchive(bytes);
 assert.equal(decode(result,'a/old.js'),'orig');
 assert.equal(decode(result,'a/lib.js'),'edited');
 assert.deepEqual(result.get('b/file.bin'),files.get('b/file.bin'));
 for(const path of ['a/.env','a/new.js','a/db.sqlite','a/verification.json','a/VERIFICATION_REPORT.json'])assert.ok(!result.has(path));
});
test('review priority explains unexpected scope and affected imports',()=>{
 const files=new Map([['main.js',"import './lib.js'"],['lib.js','export const a=1;']]);
 const rows=prioritize(compare({},Object.fromEntries(files),['main.js']).changes,inspect(files).links);
 assert.equal(rows[0].level,'High');assert.equal(rows[0].outside,true);
 assert.ok(rows[0].related.includes('main.js'));
});
test('React starter and independent kit archives reopen with their original identity',async()=>{
 const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
 const sources=Object.fromEntries(sourcePaths(catalog).map(p=>[p,read(p)]));
 const original=composeProject(catalog,sources,'tracker-local');
 const baseline=await describeBaseline(original);
 const files=await stampProject(original);
 files.set('tracker/client.tsx','mistake');
 const react=await recover({...base,starter:true,files,previous:original,expected:baseline.hashes,choices:new Map([['tracker/client.tsx','Restore']])});
 const result=inspectArchive(react.bytes);
 assert.ok((await reviewProject(result,[baseline])).baseline);
 assert.equal(decode(result,'tracker/client.tsx'),original.get('tracker/client.tsx'));
 const kit=kits.find(k=>k.id==='cohortlab');
 const prior=await stampKit(kit,buildKit(kit,p=>read(p==='LICENSE'?p:'kits/'+p)));
 const after=new Map(prior).set('app.py','edit');
 const copy=await recover({...base,files:after,previous:prior,expected:(await inspectKit(after)).hashes,choices:new Map([['app.py','Restore']])});
 assert.equal((await inspectKit(inspectArchive(copy.bytes))).kit.id,kit.id);
});
test('all prompt budgets skip sensitive input, excerpt mode never claims full-file coverage',()=>{
 const files=new Map([['app.js','function render(){return 1}\n'+'// text here\n'.repeat(1200)],['test.js','token="private-example"']]);
 for(const limit of [2000,4000,8000])for(const excerpts of [false,true]){
  const data=measure({files,paths:[...files.keys()],limit,prompt:'Repair render',task:'render',mode:'Repair',excerpts});
  assert.ok(data.count<=limit);assert.ok(!data.packet.includes('private-example'));
  if(excerpts)assert.deepEqual(data.included,[]);
 }
});
