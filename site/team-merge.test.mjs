import assert from 'node:assert/strict';
import test from 'node:test';
import {prepare,compareTeam,combine} from './team-merge.mjs';
import {inspectArchive} from './project-import.mjs';
import {stampProject} from './project-version.mjs';
import {taskStatus} from './studio.mjs';
import {stampKit,inspectKit} from './portable.mjs';
import {studio13} from '../kits/studio13.mjs';

const original=await stampProject(new Map([
 ['project.json',JSON.stringify({schemaVersion:1,configuration:'test',template:'test@1.0.0'})],
 ['one.txt','before'],['two.txt','old'],['verification.json','old evidence']
]));
original.set('.env','private');
const base=inspectArchive(await prepare(original));
const read=(files,p)=>new TextDecoder().decode(files.get(p));
test('two independent edits, identical edits and a subsequent contributor preserve inputs',async()=>{
 const a=new Map(base).set('one.txt','first').set('same.txt','ok');
 const b=new Map(base).set('same.txt','ok').set('two.txt','second');
 b.set('verification.json','invalid');
 const first=await combine(await compareTeam(base,a,b),new Map());
 const next=inspectArchive(first.bytes);
 const third=new Map(base).set('three.txt','third');
 const final=inspectArchive((await combine(await compareTeam(base,next,third),new Map())).bytes);
 assert.deepEqual(['one','two','three','same'].map(p=>read(final,p+'.txt')),['first','second','third','ok']);
 assert.equal(read(base,'one.txt'),'before');
 for(const p of ['.env','verification.json'])assert.ok(!final.has(p));
});
test('delete/modify, add/add, edit/edit and sensitive changes require decisions',async()=>{
 const a=new Map(base).set('one.txt','a').set('extra.txt','left').set('schema.sql','a');
 a.delete('two.txt');
 const b=new Map(base).set('one.txt','b').set('extra.txt','right').set('two.txt','edit');
 const review=await compareTeam(base,a,b);
 assert.equal(review.rows.filter(r=>r.conflict).length,3);
 const choices=new Map();
 for(const r of review.rows){
  assert.ok(r.required);
  await assert.rejects(combine(review,choices),/Review/);
  choices.set(r.path,'A');
 }
 const out=inspectArchive((await combine(review,choices)).bytes);
 assert.ok(!out.has('two.txt'));
 assert.equal(read(out,'extra.txt'),'left');
});
test('refuse changed original, foreign marker, configuration drift, unsafe output and credentials',async()=>{
 await assert.rejects(compareTeam(new Map(base).set('other','!'),base,base),/unchanged/);
 await assert.rejects(compareTeam(base,new Map(base).set('TEAM_BASE.json',new Uint8Array()),base));
 await assert.rejects(compareTeam(base,new Map(base).set('project.json','{}'),base),/metadata/);
 for(const [p,v] of [['ONE.txt','case'],['one.txt/child','nested'],['extra.txt','API_KEY='+'a'.repeat(20)]]){
  await assert.rejects(combine(await compareTeam(base,new Map(base).set(p,v),base),new Map()));
 }
});
test('all four standalone formats retain their recovery baseline',async()=>{
 for(const kit of studio13){
  const source=await stampKit(kit,new Map(kit.files.map(p=>[p,'original'])));
  const original=inspectArchive(await prepare(source));
  const review=await compareTeam(original,new Map(original).set('extra.txt','edit'),original);
  const out=inspectArchive((await combine(review,new Map())).bytes);
  assert.equal((await inspectKit(out)).kit.id,kit.id);
 }
});
test('failed prerequisite blocks a dependent even if it was once completed',()=>{
 const team=[{id:'a',prerequisites:[]},{id:'b',prerequisites:['a']}];
 assert.equal(taskStatus(team[1],{a:{result:'failed'},b:{result:'passed'}},team),'Blocked');
 assert.equal(taskStatus(team[1],{a:{result:'passed'}},team),'Ready');
});
