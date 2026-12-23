import fs from 'node:fs';
import assert from 'node:assert/strict';
import {measure} from './packet.mjs';
import {teamPrompt} from './studio.mjs';
import {studio13} from '../kits/studio13.mjs';
import {createCatalog} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r','');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(catalog).map(p=>[p,read(p)]));
const rows=[];
for(const kit of [...studio13,{id:'practice-local-progress',tasks:[['Check duplicate attempts','Add a regression case','features/progress.mjs, features/check.mjs']]}]){
 const files=kit.files?new Map(kit.files.map(p=>[p,read('kits/'+kit.id+'/'+p)])):composeProject(catalog,sources,kit.id,{tasks:[]});
 const team=kit.tasks.map(([text,check,paths],i)=>({id:'step-'+i,text,checks:[check],paths:paths.split(', '),owner:'Member '+i,prerequisites:[]}));
 const task=team[0];
 const m=measure({files,paths:task.paths,prompt:teamPrompt(task,team),limit:8000});
 assert.deepEqual(m.included,task.paths,kit.id+' missing context');
 assert.ok(m.full>m.count&&m.count<=8000);
 rows.push({id:kit.id,full:m.full,focused:m.count,reduction:Math.round(100*(1-m.count/m.full))});
}
const report={scope:'Synthetic team tasks. Estimated o200k_base input tokens with identical instructions for eligible files versus assigned files. No agent execution, outputs or tool usage.',rows};
const path='site/public/team-benchmark.json';
if(process.argv.includes('--write'))fs.writeFileSync(path,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),report);
console.table(rows);
