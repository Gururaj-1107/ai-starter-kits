import {readFileSync,writeFileSync} from 'node:fs';
import {referenceCheck} from './reference-checks.mjs';
import assert from 'node:assert/strict';
import {createCatalog,recommend} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
import {reviewContext} from '../catalog/handoff.mjs';
import {analyze,recommendFiles} from './analysis.mjs';
import {createInspectionHandoff} from './resume-handoff.mjs';
import {inputTokens,handoffInput} from './tokenizer.mjs';

const read=p=>readFileSync(p,'utf8');
const c=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(c).map(p=>[p,read(p)]));
const scenarios=[
  ['subscription-planner-local','Show a frontend cancellation filter',['client.tsx']],
  ['experiment-tracker-local','Validate backend runs before saving',['server.mjs']],
  ['service-sla-docker-auth','Index database schema for overdue tickets',['migrations/001-init.sql','server.mjs']],
  ['hackathon-judging-docker-auth','Review judge permissions for backend results',['server.mjs','ops/roles.mjs']],
  ['feedback-roadmap-docker-auth','Add frontend and backend stage filtering',['server.mjs','client.tsx']],
  ['incident-status-local','Test backend outage regression',['server.mjs','tests/delivery-local-harness.mjs']],
  ['hackathon-team-local','Continue roster frontend changes',['client.tsx']],
  ['equipment-lending-docker-auth','Upgrade database schema for reservations',['migrations/001-init.sql']]
];
const cases=[];
let slowest=0;
for(const t of c.templates)for(const {id} of t.configurations){
  const files=composeProject(c,sources,id);
  const start=performance.now();
  const graph=analyze(files);
  slowest=Math.max(slowest,performance.now()-start);
  const scenario=scenarios.find(row=>row[0]===id);
  if(!scenario)continue;
  const [,task,required]=scenario;
  const manual=required.map(p=>/^(ops|tests)\//.test(p)?p:t.id+'/'+p);
  const paths=recommendFiles(graph,task,reviewContext(c.resolve(id))[0],'Extended').selected.map(r=>r.path);
  const tokens=selection=>inputTokens(handoffInput(createInspectionHandoff(files,task,['Run the relevant workflow tests'],selection,new Map(),true)));
  const auto=tokens(paths),full=graph.full+tokens([]);
  const missing=manual.filter(p=>!paths.includes(p));
  cases.push({id,task,referencePassed:referenceCheck(t.id),manual,paths,missing,extra:paths.filter(p=>!manual.includes(p)),auto,manualTokens:tokens(manual),full,reduction:Math.round(100*(1-auto/full))});
}
const total=cases.reduce((n,r)=>n+r.manual.length,0);
const coverage=Math.round(100*(1-cases.reduce((n,r)=>n+r.missing.length,0)/total));
const sorted=cases.map(r=>r.reduction).sort((a,b)=>a-b);
const median=(sorted[3]+sorted[4])/2;
const result={scope:'Estimated input for task plus excerpts vs task plus eligible text. Manual file lists are fixture expectations. No agent execution.',coverage,median,cases};
const path='site/public/context-benchmark.json';
const search=Array.from({length:200},(_,i)=>({...c.templates[i%c.templates.length],id:'demo-'+i}));
const start=performance.now();
recommend(search,'a subscription renewal tracking dashboard');
console.log({coverage,median,slowestAnalysisMs:slowest,searchMs:performance.now()-start});
if(process.argv.includes('--write'))writeFileSync(path,JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),result);
assert.ok(cases.length===8&&coverage>=90&&median>=70);
