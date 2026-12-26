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
