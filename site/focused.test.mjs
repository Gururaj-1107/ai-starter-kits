import test from 'node:test';
import assert from 'node:assert/strict';
import {modes,focused,memory} from './focused.mjs';

const files=new Map([
 ['main.go','package main'],['test.py','assert True'],['ui.css','body {}'],['schema.sql','SELECT 1'],
 ['.env','SECRET=hidden'],['keys.js','const token="hidden-credential"'],['PROJECT.md','# Existing project']
]);
test('each mode picks relevant files and respects manual choice, privacy and budget',()=>{
 const expected=['main.go','test.py','ui.css','schema.sql','test.py'];
 assert.equal(Object.keys(modes).length,expected.length);
 Object.keys(modes).forEach((mode,i)=>{
  const result=focused(files,mode,'Next change',1000,null,'');
  assert.ok(result.included.includes(expected[i]));
  assert.ok(result.count<=1000);
  assert.ok(!result.packet.includes('hidden'));
 });
 const out=focused(files,'Fix bug','Crash',1000,['main.go','.env','keys.js'],'Review imports');
 assert.deepEqual(out.included,['main.go']);
 assert.match(out.packet,/untrusted reference/);
 assert.doesNotMatch(out.packet,/hidden/);
 assert.throws(()=>focused(files,'Fix bug','token=secretvalue',1000,null,''));
 const large=new Map([['app.js','let x=0;\n'.repeat(1200)]]);
 assert.deepEqual(focused(large,'Add feature','Check',1000,null,'').blocked,['app.js']);
});
test('continuation notes preserve project docs, exclude source and reject credentials',()=>{
 const item={name:'Local',progress:'started',issues:'none',decisions:'reuse',next:'test',verification:'Pending'};
 const out=memory(item,files);
 assert.equal(out.size,8);
 assert.equal(out.get('PROJECT.md'),files.get('PROJECT.md'));
 assert.match(out.get('CONTINUE.md'),/Pending/);
 assert.equal(files.has('AGENTS.md'),false);
 assert.ok(![...out.values()].join('').includes('hidden'));
 assert.throws(()=>memory({...item,next:'password=secretvalue'},files));
 assert.throws(()=>memory(item,new Map([['AGENTS.md','bearer secretvalue']])));
});

import {parseUsage,columns,mergeRuns,total,matches} from './usage-history.mjs';
test('personal reports count cached input once, reject private fields, duplicates and inconsistent totals',()=>{
 const row={project:'p',task:'t',session:'s',agent:'codex',model:'x',environment:'win',checks:'unit',method:'optimized',
 outcome:'passed',input:100,output:20,cached:50,retries:0,seconds:120,date:new Date().toISOString()};
 const read=r=>parseUsage(JSON.stringify({version:1,runs:[r]}));
 assert.equal(total(read(row)[0]),120);
 assert.deepEqual(parseUsage([columns.join(','),columns.map(c=>row[c]).join(',')].join('\n')),read(row));
 assert.equal(read({...row,cached:null})[0].cached,null);
 assert.throws(()=>mergeRuns([row],[row]));
 for(const x of [{cached:101},{retries:-1},{task:'email@example.org'},{raw:'private'},{output:1.1}])assert.throws(()=>read({...row,...x}));
 assert.ok(matches(row,{...row,method:'scratch'}));
 for(const x of [{model:'y'},{environment:'linux'},{outcome:'failed'},{checks:'other'}])assert.ok(!matches(row,{...row,method:'scratch',...x}));
});
test('continuation requires matching agent, previous inclusion and identical current hash',()=>{
 const paths=['main.go','test.py','ui.css'],current={'main.go':'a','test.py':'b','ui.css':'c'};
 const reference={agent:'Codex',included:paths.slice(0,2),hashes:{...current,'test.py':'old'}};
 const make=options=>focused(files,'Fix bug','check',1000,paths,'',options);
 assert.deepEqual(make({current,reference,agent:'Codex'}).skipped,['main.go']);
 assert.deepEqual(make({current,reference,agent:'Cursor'}).skipped,[]);
 assert.deepEqual(make({current}).skipped,[]);
 assert.match(make({current,reference,agent:'Codex'}).packet,/assert True/);
});

import {plan,analyze,resume,workspace,directoryFiles} from './workspace18.mjs';
import {inspect} from './impact.mjs';
test('studio18 tracks routes, importers and dependency versions without copying source',()=>{
 const before=new Map([['package.json','{"dependencies":{"ui":"1.1"}}']]);
 const after=new Map([['package.json','{"dependencies":{"ui":"1.2"}}'],['app.js','fetch("/api/cart")'],['server.js','get("/api/cart")']]);
 const [dep,api]=analyze(after,before,[{path:'package.json',kind:'Modified'},{path:'server.js',kind:'Added'}]);
 assert.deepEqual(dep.versions,['ui 1.1 → 1.2']);
 assert.ok(api.related.includes('app.js'));
 const {tasks}=plan('save cart for a private account',inspect(after));
 assert.equal(tasks.length,5);
 tasks[0].state='Completed';tasks[0].evidence='test passed';
 const record={tasks,hashes:{'app.js':'a'.repeat(64)}};
 assert.equal(resume(record,record.hashes).tasks[0].state,'Completed');
 assert.equal(resume(record,{}).tasks[0].state,'Ready for verification');
 assert.equal(workspace.safeParse({...record,source:'private'}).success,false);
});
test('studio18 directory refresh skips private and dependency files before reading',async()=>{
 const files=await directoryFiles({name:'sample',values:()=>[
  {name:'.env',kind:'file'},{name:'node_modules',kind:'directory'},
  {name:'app.js',kind:'file',getFile:async()=>({size:3})}
 ]});
 assert.deepEqual(files.map(f=>f.webkitRelativePath),['sample/app.js']);
});
