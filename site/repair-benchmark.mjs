import {studio14} from '../kits/studio14.mjs';
import {buildKit} from '../kits/export.mjs';
import {launchGuide,setupPrompt} from '../catalog/launch.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCatalog} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
import {repairPrompt} from '../catalog/repairs.mjs';
import {inputTokens,encoding} from './tokenizer.mjs';
const read=path=>readFileSync(path,'utf8').replaceAll('\r','');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(catalog).map(path=>[path,read(path)]));
const cases=[
  ['hackathon-team-local','local',['node','dependencies']],
  ['incident-status-local','local',['storage','port']],
  ['equipment-lending-docker-auth','compose',['docker','password']],
  ['feedback-roadmap-docker-auth','local',['secret','database']]
].map(([configuration,mode,failures])=>{
  const prompt=repairPrompt({configuration,mode,failures});
  const context=[...composeProject(catalog,sources,configuration)]
    .filter(([path])=>path!=='package-lock.json').map(([path,value])=>path+'\n'+value).join('\n');
  const focused=inputTokens(prompt),full=inputTokens(prompt+'\n'+context);
  assert.ok(focused<=2000 && focused<full);
  return {configuration,mode,failures,focused,full};
});
const guided=[];
for(const options of [{resolved:catalog.resolve('tracker-local-auth')},...studio14.map(kit=>({kit}))]){
 const {kit,resolved}=options;
 const files=kit?buildKit(kit,p=>read(p==='LICENSE'?p:'kits/'+p).replaceAll('\r','')):composeProject(catalog,sources,resolved.configuration.id);
 const guide=launchGuide(options);
 const code=guide.codes[0];
 const prompt=setupPrompt(guide,code);
 const source=[...files].filter(([p])=>p!=='package-lock.json'&&/\.(?:tsx?|m?js|py|go|java|sql|html|yaml|xml|properties|mod|txt)$/.test(p)&&p!=='doctor.py')
  .map(([p,v])=>p+'\n'+v).join('\n');
 const full=inputTokens(prompt+'\n'+source),focused=inputTokens(prompt);
 assert.ok(focused<=2000&&focused<full&&prompt.includes(guide.check));
 guided.push({id:guide.id,code,full,focused});
}
const report={guided,guidedMethod:'Same first setup failure prompt with and without eligible source and runtime files. Synthetic inputs, no model execution.',encoding,scope:'Estimated repair prompt vs same prompt plus exported text except lockfile. Excludes agent activity.',cases};
const path='site/public/repair-benchmark.json';
if(process.argv.includes('--write')) writeFileSync(path,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),report);
console.log(cases);
