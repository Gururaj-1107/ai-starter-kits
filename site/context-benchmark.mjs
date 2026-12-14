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
  ['roadmap-local','Check skill cycle validation in backend',['server.mjs']],
  ['roadmap-local','Show prerequisites on frontend',['client.tsx']],
  ['construction-local','Reject duplicate costs in backend',['server.mjs']],
  ['practice-local','Add frontend problem sorting',['client.tsx']],
  ['study-planner-local','Enforce session bounds in backend',['server.mjs']],
  ['study-planner-local','Render weekly workload on frontend',['client.tsx']],
  ['grant-tracker-local','List overdue grants in backend',['server.mjs']],
  ['grant-tracker-local','Group funding stages on frontend',['client.tsx']],
  ['field-inspection-local','Prevent edits after sign off in backend',['server.mjs']],
  ['field-inspection-local','Show incomplete items on frontend',['client.tsx']],
  ['experiment-tracker-local','Compare latest metrics in frontend',['client.tsx']],
  ['dataset-labeling-local','Normalize labels in backend',['server.mjs']],
  ['budget-ledger-local','Add frontend expense summary',['client.tsx']],
  ['reading-library-local','Reject empty titles in backend',['server.mjs']],
  ['csv-review-local','Show frontend validation errors',['client.tsx']],
  ['recipe-scaling-local','Check ingredient ratios in backend',['server.mjs']],
  ['public-changelog-local','Render release dates on frontend',['client.tsx']],
  ['incident-status-local','Group resolved services on frontend',['client.tsx']],
  ['placement-docker-auth','Validate drive eligibility in workflow',['workflow.mjs']],
  ['freelance-docker-auth','Review invoice workflow and permissions',['workflow.mjs','ops/roles.mjs']],
  ['warehouse-docker-auth','Check transfer database schema',['migrations/001-init.sql']],
  ['submission-docker-auth','Add public showcase workflow',['workflow.mjs']],
  ['roadmap-local','Recheck prerequisite backend rules',['server.mjs']],
  ['tracker-local-kanban','Add kanban lanes in the backend',['features/kanban.mjs']],
  ['practice-local-filters','Adjust filters backend',['features/filters.mjs']],
  ['service-sla-comments-docker-auth','Review comments permissions',['features/comments.mjs']],
  ['recruitment-comments-docker-auth','Update discussion frontend panel',['features/panel.tsx']],
  ['hackathon-team-local-kanban','Filter kanban backend',['features/kanban.mjs']],
  ['reading-library-local-filters','Edit frontend panel labels',['features/panel.tsx']],
  ['construction-local','Add supplier frontend summary',['client.tsx']],
  ['restaurant-docker-auth','Review order database schema',['migrations/001-init.sql']],
  ['practice-local','Validate backend import',['server.mjs']],
  ['hackathon-team-local-reporting-kanban','Change reporting backend',['features/reporting.mjs']],
  ['grant-tracker-local-calendar-activity','Review calendar backend',['features/calendar.mjs']],
  ['practice-local','Show frontend revision topic filters',['client.tsx']],
  ['construction-local','Test backend budget regression',['server.mjs','tests/delivery-local-harness.mjs']],
  ['restaurant-docker-auth','Review backend permissions on sales',['server.mjs','ops/roles.mjs']],
  ['recruitment-docker-auth','Add database schema for evaluations',['migrations/001-init.sql']],
  ['study-planner-local-calendar','Test calendar backend export',['features/calendar.mjs']],
  ['grant-tracker-local-activity','Review activity database schema',['features/activity.sql']],
  ['hackathon-team-local-reporting','Review reporting backend summary',['features/reporting.mjs']],
  ['study-planner-local-calendar-reporting','Filter reporting by category in frontend panel',['features/panel.tsx']],
  ['subscription-planner-local','Show a frontend cancellation filter',['client.tsx']],
  ['experiment-tracker-local','Validate backend runs before saving',['server.mjs']],
  ['service-sla-docker-auth','Index database schema for overdue tickets',['migrations/001-init.sql','server.mjs']],
  ['hackathon-judging-docker-auth','Review judge permissions for backend results',['server.mjs','ops/roles.mjs']],
  ['feedback-roadmap-docker-auth','Add frontend and backend stage filtering',['server.mjs','client.tsx']],
  ['incident-status-local','Test backend outage regression',['server.mjs','tests/delivery-local-harness.mjs']],
  ['hackathon-team-local','Continue roster frontend changes',['client.tsx']],
  ['equipment-lending-docker-auth','Upgrade database schema for reservations',['migrations/001-init.sql']]
];
// Paired tests exercise intent and a smaller selection budget on the same labeled tasks.
const original=scenarios.slice();
for(const [id,task,required] of original){
 scenarios.push([id,'Debug and test. '+task,required,3000],[id,'Refactor without changing behavior. '+task,required,2000]);
}
const cases=[];
let slowest=0;
for(const t of c.templates)for(const {id} of t.configurations){
  const files=composeProject(c,sources,id);
  const start=performance.now();
  const graph=analyze(files);
  slowest=Math.max(slowest,performance.now()-start);
  for(const scenario of scenarios.filter(row=>row[0]===id)){
  const [,task,required,budget=4000]=scenario;
  const manual=required.map(p=>/^(ops|tests|features)\//.test(p)?p:t.id+'/'+p);
  const contexts=reviewContext(c.resolve(id));
  const paths=recommendFiles(graph,task,contexts.find(a=>a.sources.includes(manual[0]))??contexts[0],'Extended',budget).selected.map(r=>r.path);
  const tokens=selection=>inputTokens(handoffInput(createInspectionHandoff(files,task,['Run the relevant workflow tests'],selection,new Map(),true)));
  const auto=tokens(paths),full=graph.full+tokens([]);
  const missing=manual.filter(p=>!paths.includes(p));
  const index=scenarios.indexOf(scenario);
  const structural=index<34||index>=50;
  if(structural)for(const path of manual)assert.ok(files.has(path)&&graph.nodes.some(n=>n.path===path));
  cases.push({id,task,budget,withinBudget:auto<=budget,referencePassed:structural?'Expected files parsed in exported project':referenceCheck(t.id,task),manual,paths,missing,extra:paths.filter(p=>!manual.includes(p)),auto,manualTokens:tokens(manual),full,reduction:Math.round(100*(1-auto/full))});
}
}
const total=cases.reduce((n,r)=>n+r.manual.length,0);
const coverage=Math.round(100*(1-cases.reduce((n,r)=>n+r.missing.length,0)/total));
const sorted=cases.map(r=>r.reduction).sort((a,b)=>a-b);
const median=(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2;
const result={withinBudget:cases.filter(c=>c.withinBudget).length,scope:'Estimated input for task plus excerpts vs task plus eligible text. Manual file lists are fixture expectations. No agent execution.',coverage,median,cases};
const path='site/public/context-benchmark.json';
const search=Array.from({length:500},(_,i)=>({...c.templates[i%c.templates.length],id:'demo-'+i}));
const start=performance.now();
recommend(search,'a subscription renewal tracking dashboard');
console.log({coverage,median,slowestAnalysisMs:slowest,searchMs:performance.now()-start});
if(process.argv.includes('--write'))writeFileSync(path,JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),result);
assert.ok(cases.length===150&&coverage>=90&&median>=80);
