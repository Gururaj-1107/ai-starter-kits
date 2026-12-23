import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {build as viteBuild} from 'vite';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve,dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {recordSchema} from './record-schema.mjs';
import {buildPlan,newRow} from './architect.mjs';
import {archiveProject} from './archive.mjs';
import {inspectArchive} from './project-import.mjs';
import {describeBaseline,reviewProject} from './project-version.mjs';
import {planUpgrade,finishUpgrade} from './feature-upgrade.mjs';
import {defaults} from './studio.mjs';
import {labels,customizeLabels} from '../catalog/labels.mjs';
import {themed} from '../catalog/blueprint.mjs';
import {createCatalog} from '../catalog/engine.mjs';
import {sourcePaths,composeProject} from '../catalog/compose.mjs';
import {availablePort,waitForTracker} from '../tests/tracker-harness.mjs';

const read=p=>fs.readFileSync(p,'utf8');
const c=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(c).map(p=>[p,read(p)]));
const m={id:'entries',label:'Issue',create:true,update:true,remove:true,statuses:['Open','Closed'],
 fields:[{id:'cost',type:'integer',sample:4,required:true,label:'Hours',visible:true,search:true}]};
function build(id,models){
 return buildPlan(c,{schemaVersion:2,configuration:c.templates.find(t=>t.id===id).defaultConfiguration,studio:{...defaults,models},
  name:'My app',slug:'my-app',theme:'Ocean',dark:false,description:'',roles:'',audience:'',agent:'Codex',setup:{},requirements:[newRow('Track issues')]},
  (cfg,tasks)=>composeProject(c,sources,cfg,{tasks}));
}
test('all themed hosts package record routes and reject unsafe or circular models',async()=>{
 for(const id of themed){
  const {files}=await build(id,[m]);
  assert.ok([...files.keys()].some(p=>p.endsWith('/records.sql')));
 }
 for(const model of [{...m,parent:m.id},{...m,id:'x;drop'},{...m,fields:[...m.fields,...m.fields]}])await assert.rejects(build('practice',[model]));
});
for(const id of ['practice','construction','roadmap'])test(id+' customized ZIP preserves records and parent constraints',async t=>{
 const {files}=await build(id,[{...m,fields:[{...m.fields[0],unique:true}]},{...m,id:'notes',parent:'entries',remove:false},{...m,id:'links',parent:'entries',peer:'notes'}]);
 const cwd=fs.mkdtempSync(resolve('.verify-record-'));
 t.after(()=>fs.rmSync(cwd,{recursive:true,force:true,maxRetries:4}));
 function extract(project){
 for(const [p,v] of inspectArchive(archiveProject(project))){
   const path=resolve(cwd,p);
   fs.mkdirSync(dirname(path),{recursive:true});fs.writeFileSync(path,v);
 }
 }
 extract(files);
 if(id==='practice')await viteBuild({root:cwd,configFile:false,logLevel:'error'});
 const port=await availablePort(),origin='http://127.0.0.1:'+port;
 const call=(path,method='GET',data)=>fetch(origin+'/api/records/'+path,{method,headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 for(let i=0;i<2;i++){
  if(i&&id!=='roadmap'){
   const prepare=cfg=>composeProject(c,sources,cfg,{tasks:[]});
   const baseline=await describeBaseline(prepare(id+'-local'));
   const local=inspectArchive(archiveProject(files));
   const review=await reviewProject(local,[baseline]);
   const plan=await planUpgrade(c,{...review,files:local},id+'-local-progress',prepare);
   const upgraded=await finishUpgrade(plan);
   assert.equal(JSON.parse(upgraded.get('BLUEPRINT.json')).configuration,plan.to);
   assert.equal(JSON.parse(upgraded.get('DELIVERY_PLAN.json')).configuration,plan.to);
   for(const p of ['project-theme.css','index.html','local-workspace/records.json','package.json'])
    assert.deepEqual(upgraded.get(p),local.get(p));
   extract(upgraded);
   await viteBuild({root:cwd,configFile:false,logLevel:'error'});
  }
  const child=spawn(process.execPath,[id+'/server.mjs'],{cwd,env:{...process.env,PORT:String(port)},stdio:'inherit'});
  try{
   await waitForTracker(origin,()=>assert.equal(child.exitCode,null));
   if(i&&id!=='roadmap')assert.equal((await fetch(origin+'/api/features/progress')).status,200);
   assert.equal((await call('entries/seed','POST')).status,204);
   const rows=await (await call('entries')).json();
   assert.equal(rows.length,1);
   assert.equal(rows[0].cost,i?8:4);
   if(i&&id==='practice'&&process.env.PLAYWRIGHT_CHROMIUM_CHANNEL){
    const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL});
    try{
     const page=await browser.newPage();page.setDefaultTimeout(5000);
     await page.goto(origin);
     await page.locator('#records summary').first().click();
     await page.locator('#records td').filter({hasText:'Weekly'}).waitFor();
     await page.getByRole('button',{name:'Edit',exact:true}).first().click();
     assert.equal(await page.locator('#records input[type=number]').first().inputValue(),'8');
     await page.evaluate(()=>window.dispatchEvent(new Event('session-changed')));
     assert.equal(await page.locator('#records td').count(),0);
    }finally{await browser.close();}
   }
   if(i)continue;
   const data={title:'Weekly',status:'Open',cost:8};
   assert.equal((await call('entries','POST',{...data,cost:'bad'})).status,400);
   assert.equal((await call('entries/1','PUT',data)).status,200);
   assert.equal((await call('notes','POST',{...data,parent_id:1})).status,201);
   assert.equal((await call('entries','POST',data)).status,409);
   const link={...data,parent_id:1,peer_id:1};
   assert.equal((await call('links','POST',link)).status,201);
   assert.equal((await call('links','POST',link)).status,409);
   assert.equal((await call('links/1','PUT',{...link,peer_id:999})).status,409);
   assert.equal((await call('entries/1','DELETE')).status,409);
   assert.equal((await call('notes/1','DELETE')).status,404);
  }finally{if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}}
 }
});

test('every native label can be renamed without altering executable markup',async()=>{
 assert.equal(themed.length,17);
 for(const id of themed){
  const {files}=await build(id,[m]);
  const path=id+'/client.tsx';
  customizeLabels(files,id,Object.fromEntries(labels[id].map(k=>[k,'Name " </script> $&'])));
  assert.ok(!files.get(path).includes('</script>'));
  assert.ok(files.get(path).includes('Name '),id);
  assert.throws(()=>customizeLabels(files,id,{unknown:'Bad'}));
 }
});


test('ambiguous entity and field names cannot shadow a unique index',t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 const sql=recordSchema([
   {id:'a',fields:[{id:'b__c_unique',indexed:true},{id:'b__c',unique:true}]},
   {id:'a__b',fields:[{id:'c',unique:true}]}
 ]);
 db.exec(sql);
 db.exec(sql);
 for(const [table,field] of [['a','b__c'],['a__b','c']]){
   const insert=db.prepare('INSERT INTO custom_'+table+' (owner,payload) VALUES (?,?)');
   const payload=JSON.stringify({[field]:1});
   insert.run('owner',payload);
   assert.throws(()=>insert.run('owner',payload),/UNIQUE constraint/);
   insert.run('other',payload);
 }
});
