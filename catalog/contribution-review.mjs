import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createCatalog} from './engine.mjs';
import {reviewContext} from './handoff.mjs';

const words=text=>new Set(text.toLowerCase().match(/[a-z0-9]{4,}/g));
function overlap(a,b){
 const left=words(a),right=words(b);
 return [...left].filter(w=>right.has(w)).length/Math.max(1,new Set([...left,...right]).size);
}
const read=p=>readFileSync(p,'utf8');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const fixtures=JSON.parse(read('tests/benchmark-fixtures.json')).fixtures;
const history=execFileSync('git',['log','-100','--format=commit %h %cs','--name-only','--','*.mjs','*.tsx','*.sql'],{encoding:'utf8'}).split(/^commit /m).slice(1);
const output=[];
for(const t of catalog.templates){
 const sources=t.files.map(f=>f.source);
 const activity=history.filter(item=>item.split('\n').some(p=>sources.includes(p))).slice(0,3).map(item=>item.split('\n')[0]);
 const similar=catalog.templates.filter(x=>x!==t&&overlap(t.description,x.description)>=0.35).map(x=>x.id);
 const feedback=[];
 if(!fixtures.some(f=>t.configurations.some(c=>c.id===f.configuration)))feedback.push('Add a first-change fixture.');
 if(!activity.length)feedback.push('Review history outside this checkout or in the PR.');
 if(similar.length)feedback.push('Explain how the workflow differs from '+similar.join(', ')+'.');
 const presets=t.configurations.map(({id})=>{
  const r=catalog.resolve(id);
  const licenses=r.modules.map(m=>m.provenance?.license).concat(r.features.map(f=>f.license));
  if(licenses.some(l=>!l))feedback.push('Check dependency provenance for '+id);
  const tests=[...new Set(reviewContext(r).flatMap(x=>x.tests))];
  if(!tests.length)feedback.push('Map a workflow regression for '+id);
  return {id,licenses:[...new Set(licenses)],tests,features:r.features.map(f=>f.id)};
 });
 output.push({id:t.id,activity,similar,presets,feedback});
}
console.log(JSON.stringify({version:1,scope:'Repository metadata and recent source history only. Inspect licenses and CI evidence separately. No submitted code executed.',output},null,2));
