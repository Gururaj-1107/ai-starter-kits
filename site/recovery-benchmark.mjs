import assert from 'node:assert/strict';
import fs from 'node:fs';
import {kits} from '../kits/catalog.mjs';
import {buildKit} from '../kits/export.mjs';
import {measure} from './packet.mjs';
import {inputTokens} from './tokenizer.mjs';
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r','');
import {createCatalog} from '../catalog/engine.mjs';import {composeProject,sourcePaths} from '../catalog/compose.mjs';
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json'))),sources=Object.fromEntries(sourcePaths(catalog).map(p=>[p,read(p)]));const make=id=>composeProject(catalog,sources,id,{tasks:[]});
const cases=[
 ['study-planner-local-calendar','calendar','Calendar export dates do not match scheduled sessions','register','verifyFeatures'],
 ['practice-local-progress','progress','Progress counts repeat attempted problems','register','verifyFeatures'],
 ['construction-local-deadlines','deadlines','Deadlines omit an upcoming milestone','register','verifyFeatures'],
 ['schemaguard','python','Validate missing dataset values without counting empty keys twice','def validate','test_validation'],
 ['localeflow','python','Compare repeated placeholders when translations omit a name','def compare','test_compare'],
 ['cohortlab','python','Report distinct members across a gap in retention data','def report','test_distinct_and_gap'],
 ['pipelineforge','go','Reject a cycle in a pipeline schedule','func schedule','TestSchedule'],
 ['cachelab','go','Repair replay when TTL expires on an exact tick','func replay','TestReplay'],
 ['rankroom','go','Tally a runoff with a tied elimination','func tally','TestRunoff'],
 ['ledgercore','java','Reject a second reversal on concurrent post requests',' post(','def post'],
 ['quotahub','java','Reserve credits without exceeding the workspace quota under concurrent requests','void reserve','def post'],
 ['parcelrelay','java','Avoid recording the same parcel scan twice',' scan(','def scan']
];
const rows=cases.map(([id,type,issue,sourceAnchor,testAnchor])=>{
 const kit=kits.find(k=>k.id===id);
 const files=kit?buildKit(kit,p=>read(p==='LICENSE'?p:'kits/'+p)):make(id);
 const paths=({python:['app.py','test_app.py'],go:['main.go','main_test.go'],java:['src/main/java/desk/Desk.java','check.py']})[type]??['features/'+type+'.mjs','features/check.mjs'];
 const prompt='Repair one issue. '+issue+'. Reproduce with a regression check and report the outcome. Preserve unrelated changes.';
 const params={files,paths,prompt,task:issue,mode:'Repair',changed:[paths[0]],limit:8000};
 const selected=measure(params), excerpt=measure({...params,excerpts:true});
 const full=selected.full;
 assert.ok(full&&excerpt.packet.includes(sourceAnchor)&&excerpt.packet.includes(testAnchor),id+' needs source and regression evidence');
 assert.equal(selected.included.length,2);
 assert.equal(excerpt.count,inputTokens(excerpt.packet));
 return {id,issue,paths,full,selected:selected.count,excerpts:excerpt.count,reduction:Math.round(100*(full-excerpt.count)/full)};
});
const sorted=rows.map(r=>r.reduction).sort((a,b)=>a-b);
const median=(sorted[5]+sorted[6])/2;
const result={scope:'Synthetic repair tasks using identical instructions. Estimated o200k_base inputs for eligible project files, selected files and excerpts. No agent execution or total usage measurement.',median,rows};
const path='site/public/recovery-benchmark.json';
if(process.argv.includes('--write'))fs.writeFileSync(path,JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),result);
assert.ok(median>=50);
console.log(rows.length,'repair cases, median excerpt input reduction',median+'%');
