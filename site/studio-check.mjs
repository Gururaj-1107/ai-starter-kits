import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {kits} from '../kits/catalog.mjs';
import {buildKit} from '../kits/export.mjs';
import {stampKit,inspectKit,followup,eligible,suggest} from './portable.mjs';
import {inputTokens} from './tokenizer.mjs';
import {inspectArchive} from './project-import.mjs';
import {archiveProject} from './archive.mjs';
import {fit} from './fit.mjs';
import {createCatalog} from '../catalog/engine.mjs';
import {parseProjectBrief,recommendProject} from '../catalog/recommend-project.mjs';

const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const cases=read('tests/fit-cases.txt').trim().split('\n').concat([
 'survey|compare anonymous survey ratings by group in Python',
 'seatflow|Java concert seat holds',
 'hooks|Go webhook receiver',
 'logscope|Python logs grouped by service severity',
 'booking|Java inspection scheduling',
 'reconcile|Python reconcile ledger transactions',
 'verify|Go release artifact integrity',
 'charge|Java charging station queue without Docker',
 'solar|Python solar panel analysis',
 'survey|FastAPI questionnaire distribution',
 'seatflow|Spring seat reservations',
 'hooks|local webhook payloads'
]);
const misses=[];
for(const row of cases){
 const [id,brief]=row.split('|');
 const {requirements,setup}=parseProjectBrief(brief);
 const preferred=recommendProject(catalog,requirements,setup).suggestions.map(s=>s.template);
 const ranked=[...preferred,...kits].map(t=>({id:t.id,...fit(brief,t)}))
  .filter(t=>t.allowed).map(t=>({...t,score:t.score+(preferred.some(x=>x.id===t.id)?6:0)}))
  .sort((a,b)=>b.score-a.score).slice(0,3);
 if(!ranked.some(t=>t.id===id))misses.push(id);
}
console.log('Top three',cases.length-misses.length,'/',cases.length,misses);
assert.ok(misses.length<=cases.length*.1);
assert.ok(!fit('Java without Docker',kits.find(k=>k.id==='seatflow')).allowed);
assert.ok(!fit('JavaScript',kits.find(k=>k.id==='charge')).allowed);

const rows=[];
for(const kit of kits){
 const source=p=>read(p==='LICENSE'?p:'kits/'+p.replace(/^[^/]+\/(layout|dashboard)\.py$/,'common/$1.py'));
 const base=buildKit(kit,source);
 const folder=await stampKit(kit,base);
 const archive=inspectArchive(archiveProject(folder));
 assert.deepEqual((await inspectKit(archive)).changes,[]);
 assert.equal((await inspectKit(base)).legacy,true);
 archive.set('new.py','pass');
 archive.set(kit.files[0],'modified');
 archive.delete(kit.files[1]);
 assert.deepEqual((await inspectKit(archive)).changes.map(c=>c.kind).sort(),['Added','Modified','Removed']);
 archive.set('.env','private');
 assert.ok(!eligible(archive).includes('.env'));
 assert.deepEqual(suggest(archive,'zzyyxx'),[]);
 for(const task of kit.tasks){
  const paths=task[2].split(', ');
  for(const p of paths)assert.ok(base.has(p),kit.id+' '+p);
  assert.deepEqual([...followup(kit,'',task[0],task[1],paths).keys()],['NEXT_TASK.md']);
 }
 const task=kit.tasks[0];
 const scratch=inputTokens(['Build a working project from scratch using',kit.stack,kit.description,kit.design,kit.sample,'Then implement',task[0],task[1]].join('\n'));
 const focus=['FIRST_PROMPT.md','AGENTS.md','PROJECT.md','prompts/task-1.md'].map(p=>base.get(p)).join('\n');
 const full=inputTokens([focus,...eligible(base).map(p=>base.get(p))].join('\n'));
 const focused=inputTokens(focus);
 const selected=inputTokens([focus,...task[2].split(', ').map(p=>base.get(p))].join('\n'));
 rows.push({id:kit.id,scratch,full,focused,selected,reduction:Math.round(100*(1-focused/full))});
}
const sorted=rows.map(row=>row.reduction).sort((a,b)=>a-b);
const median=(sorted[Math.floor((rows.length-1)/2)]+sorted[Math.floor(rows.length/2)])/2;
const report={scope:'o200k_base input only. Scratch is a short specification without source. Full includes eligible source and instructions. Focused includes instructions and file references only. Selected also includes the referenced source in full. Reduction compares focused with full. No agent execution.',median,rows};
const path='site/public/standalone-benchmark.json';
if(process.argv.includes('--write'))writeFileSync(path,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),report);
console.log(report);
assert.ok(median>=70);
