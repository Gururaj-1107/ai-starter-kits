import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect,impact,scope,roots} from './impact.mjs';
import {measure} from './packet.mjs';
import {snapshot,compare,baseline,storageKey} from './task-review.mjs';
import {suggest} from './portable.mjs';

test('application isolation, direct imports and manual selections',async()=>{
 const files=new Map([['a/package.json','{}'],['a/app.ts',"import {cart} from './cart'"],['a/cart.ts','export const cart=[]'],['a/.env','secret'],['b/go.mod','module test'],['b/main.go','package main']]);
 assert.deepEqual(roots(files),['','a/','b/']);
 const a=scope(files,'a/');
 assert.deepEqual([...a.keys()],['a/package.json','a/app.ts','a/cart.ts']);
 assert.deepEqual(inspect(a).links.get('a/app.ts'),['a/cart.ts']);
 const ui=inspect(new Map([['app.ts',"import './item'; import './item.css'"],['item.tsx',''],['item.css','']]));
 assert.deepEqual(ui.links.get('app.ts'),['item.tsx','item.css']);
 assert.notEqual(storageKey({projectId:'x'}),storageKey({projectId:'y'}));
 const secretFiles=new Map([['a.ts','const api_key = "private_example"'],['b.ts','TOKEN=private_example'],['.env','private_example']]);
 const safe=measure({files:secretFiles,paths:[...secretFiles.keys()],prompt:'test'});
 assert.deepEqual(safe.included,[]);
 assert.doesNotMatch(safe.packet,/private_example/);
 const hashes=await snapshot(a);
 const v1={version:1,key:'external',task:'cart',acceptance:'empty',hashes,paths:['a/cart.ts']};
 baseline.parse(v1);
 baseline.parse({...v1,version:2,root:'a/',projectId:crypto.randomUUID(),included:[]});
 a.delete('a/app.ts');
 assert.ok(compare(hashes,await snapshot(a),v1.paths).changes[0].outside);
});

test('24 task benchmark across eight synthetic project structures',async()=>{
 const projects=[
  ['ts','cart discounts shipping refunds receipts tax coupon currency'],
  ['js','player playlist tracks volume repeat lyrics artist album'],
  ['py','rainfall forecast station pressure humidity wind temperature alerts'],
  ['py','grades attendance exams courses students timetable tutoring credits'],
  ['go','latency uptime retries alerts sampling metrics traces health'],
  ['go','quota storage archive cleanup retention search transfer sharing'],
  ['java','invoice overdue payments accounts rates statements deposit ledger'],
  ['java','train platform fares tickets stops baggage refunds passenger']
 ];
 const reductions=[];
 let hit=0,total=0;
 for(const [ext,names] of projects){
  const modules=names.split(' ');
  const files=new Map();
  const path=(name,test=false)=>'src/'+name+(test?'_test':'')+'.'+ext;
  for(const name of modules){
   const code={
    ts:'export function '+name+'(value:number){return Math.max(0,value)}',
    js:'export function '+name+'(value){return Math.max(0,value)}',
    go:'package service\nfunc '+name+'(value int) int { if value < 0 { return 0 }; return value }',
    java:'class '+name+' { static int normalize(int value){return Math.max(0,value);} }',
    py:'def '+name+'(value):\n    return max(0,value)'
   }[ext];
   files.set(path(name),code);
   files.set(path(name,true),{
    ts:"import {"+name+"} from './"+name+"'\nif ("+name+"(-1)!==0) throw Error()",
    js:"import {"+name+"} from './"+name+"'\nif ("+name+"(-1)!==0) throw Error()",
    py:'from '+name+' import '+name+'\nassert '+name+'(-1)==0',
    go:'package service\nimport "testing"\nfunc Test'+name+'(t *testing.T){ if '+name+'(-1)!=0 { t.Fail() } }',
    java:'class '+name+'_test { void check(){ assert '+name+'.normalize(-1)==0; } }'
   }[ext]);
  }
  files.set('config.py','api_key="private_example"');
  for(const [i,name] of modules.slice(0,3).entries()){
   const prompt=['Cap '+name+' at 100','Reject negative '+name+' values','Preserve zero for '+name][i]+'. Update the regression check.';
   const paths=[...new Set([...impact(inspect(files),prompt).keys(),...suggest(files,prompt)])].slice(0,8);
   const input={files,paths,prompt,current:await snapshot(files)};
   const fresh=measure(input);
   const reference={included:fresh.included,hashes:input.current};
   const edited=new Map(files).set(path(name),files.get(path(name)).replaceAll('0','1'));
   const delta=measure({...input,files:edited,current:await snapshot(edited),reference,mode:'Continue session'});
   assert.ok(delta.packet.includes(edited.get(path(name))));
   assert.ok(delta.count<fresh.count);
   assert.doesNotMatch(fresh.packet+delta.packet,/private_example/);
   for(const p of [path(name),path(name,true)]){
    total++;
    if(fresh.included.includes(p))hit++;else console.log('Miss',p);
   }
   reductions.push(100*(1-fresh.focused/fresh.full));
   console.log(ext,name,fresh.full,fresh.focused,delta.count);
  }
 }
 reductions.sort((a,b)=>a-b);
 const median=(reductions[11]+reductions[12])/2;
 console.log({hit,total,median});
 assert.ok(hit/total>=.9&&median>=50);
});
