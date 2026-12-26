import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createCatalog} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
import {readReport,repairPrompt} from '../catalog/repairs.mjs';
import {catalogBaseline} from './resume-review.mjs';

const read=path=>readFileSync(path,'utf8');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(catalog).map(path=>[path,read(path)]));

test('clean preflight checks node, dependencies, environment, storage and occupied ports without reporting values',async t=>{
  const cwd=mkdtempSync(join(tmpdir(),'doctor-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const config='tracker-local-auth';
  const files=composeProject(catalog,sources,config);
  const write=(path,body)=>writeFileSync(join(cwd,path),body);
  for(const path of ['doctor.mjs','project.json','package.json']) write(path,files.get(path));
  const server=createServer().listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const env={...process.env,PORT:String(server.address().port),DATABASE_PATH:'package.json/bad',BETTER_AUTH_SECRET:'private-string'};
  function run(status){
    const result=spawnSync(process.execPath,['doctor.mjs','--json'],{cwd,env,encoding:'utf8'});
    assert.equal(result.status,status,result.stderr);
    assert.ok(!result.stdout.includes('private-string'));
    return readReport(result.stdout,config);
  }
  const pkg=JSON.parse(files.get('package.json'));
  write('package.json',JSON.stringify({...pkg,engines:{node:'1.0.0'}}));
  assert.deepEqual(run(1).failures,['node','dependencies','storage','secret','port']);
  server.close();
  await once(server,'close');
  write('package.json',files.get('package.json'));
  env.DATABASE_PATH='data/demo.sqlite';
  env.BETTER_AUTH_SECRET='private-string'.repeat(4);
  for(const dep of Object.keys({...pkg.dependencies,...pkg.devDependencies})){
    mkdirSync(join(cwd,'node_modules',dep),{recursive:true});
    write('node_modules/'+dep+'/package.json','{}');
  }
  assert.equal(repairPrompt(run(0)),'');
});
test('reports only admit known failure codes for the selected configuration',()=>{
  const config='tracker-local';
  const report={configuration:config,version:1,mode:'local',failures:['port']};
  for(const bad of [{extra:'secret'},{configuration:'other'},{version:2},{failures:['__proto__']},{failures:['port','port']},{mode:'run'}])
    assert.throws(()=>readReport(JSON.stringify({...report,...bad}),config));
  assert.throws(()=>readReport(' '.repeat(2049),config));
  assert.match(repairPrompt(readReport(JSON.stringify(report),config)),/port/);
});
test('PR 26 project fingerprints still resolve for all earlier configurations',async()=>{
  const {entries}=JSON.parse(read('site/baselines/catalog-be09228.json'));
  assert.equal(entries.length,41);
  for(const {baselineId} of entries) assert.equal((await catalogBaseline({schemaVersion:2,baselineId})).baselineId,baselineId);
});

import {launchGuide,parseSetup,setupPrompt} from '../catalog/launch.mjs';
import {kits} from '../kits/catalog.mjs';
import {buildKit} from '../kits/export.mjs';

test('all starter guides match the commands in their ZIPs across platforms',()=>{
 const presets=JSON.parse(read('catalog/catalog.json')).templates.flatMap(t=>t.configurations);
 assert.equal(presets.length,123);
 assert.equal(kits.length,52);
 for(const options of [...presets.map(c=>({resolved:catalog.resolve(c.id)})),...kits.map(kit=>({kit}))]){
  const {kit,resolved}=options;
  const files=kit?buildKit(kit,p=>read(p==='LICENSE'?p:'kits/'+p.replace(/^[^/]+\/(layout|dashboard)\.py$/,'common/$1.py'))):composeProject(catalog,sources,resolved.configuration.id);
  for(const path of ['START_HERE.md','FIRST_WORKFLOW.md','TROUBLESHOOTING.md','PROJECT.md','NEXT_TASK.md','AGENTS.md',kit?'doctor.py':'doctor.mjs'])
   assert.ok(files.get(path)?.trim(),path);
  for(const os of ['Windows','Linux','macOS']){
   const guide=launchGuide({...options,os});
   assert.ok(files.get('START_HERE.md').includes(guide.check));
   assert.equal(guide.stages.length,6);
   assert.ok(guide.flow.filter(Boolean).length>=2,guide.id);
   assert.doesNotMatch(files.get('START_HERE.md'),/undefined|\[object Object\]/);
   const valid={version:1,configuration:guide.id,mode:guide.mode,failures:[]};
   assert.deepEqual(parseSetup(JSON.stringify(valid),guide),valid);
   for(const code of guide.codes){
    assert.equal(parseSetup(JSON.stringify({...valid,failures:[code]}),guide).failures[0],code);
    assert.ok(setupPrompt(guide,code).includes(guide.check));
   }
   for(const bad of [{mode:'unknown'},{version:2},{configuration:'foreign'},{failures:['bad']},{extra:'no'},{failures:['port','port']}]){
    assert.throws(()=>parseSetup(JSON.stringify({...valid,...bad}),guide));
   }
  }
 }
});

test('isolated standalone setup probes reject missing tools without exposing paths',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'preflight-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const py=spawnSync('python',['-c','import sys;print(sys.executable)'],{encoding:'utf8'});
 if(py.status!==0)return t.skip('Python available in standalone CI');
 for(const id of ['sensorpulse','pathgrid','cupcycle']){
  const kit=kits.find(k=>k.id===id),guide=launchGuide({kit});
  const files=buildKit(kit,p=>read(p==='LICENSE'?p:'kits/'+p));
  writeFileSync(join(cwd,'doctor.py'),files.get('doctor.py'));
  const run=spawnSync(py.stdout.trim(),['-I','doctor.py'],{cwd,env:{...process.env,PATH:'',Path:'',PORT:'invalid',API_KEY:'private-test-value'},encoding:'utf8'});
  assert.equal(run.status,1,run.stderr);
  const raw=read(join(cwd,'SETUP_REPORT.json'));
  assert.ok(!raw.includes('private-test-value')&&!raw.includes('preflight-'));
  const result=parseSetup(raw,guide);
  assert.ok(result.failures.includes('port'));
  assert.ok(result.failures.includes({sensorpulse:'packages',pathgrid:'module',cupcycle:'java'}[id]));
 }
});
