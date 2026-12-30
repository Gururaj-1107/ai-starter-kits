import {reviewContext,workingFeatures} from './handoff.mjs';

const safe=value=>String(value).replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/[\\`*_\[\]<>|#!]/g,'\\$&');
const put=(files,path,lines)=>files.set(path,lines.join('\n')+'\n');

export function projectDocs(files,resolved,tasks,{plan,guide='AGENTS.md',active=0,verified=new Set(),name}={}){
  const {template,configuration,capabilities}=resolved;
  const areas=reviewContext(resolved);
  const included=workingFeatures(resolved);
  const pg=capabilities.includes('postgres-storage');
  const entries=tasks.map((task,i)=>{
    const id=task.id||'task-'+(i+1);
    const area=areas.find(a=>a.id===task.area)||areas[0];
    const prerequisites=task.prerequisites||[];
    const status=verified.has(id)?'reported complete':prerequisites.every(p=>verified.has(p))?'ready':'blocked';
    const sources=[...new Set([...(area?.sources||[]),...(area?.tests||[])])].filter(p=>files.has(p));
    return {id,path:'prompts/task-'+(i+1)+'.md',sources,prerequisites,status};
  });
  const ready=entries[active]?.status==='ready'?entries[active]:entries.find(t=>t.status==='ready');
  const migrations=[...files.keys()].filter(path=>path.endsWith('.sql')&&path.includes('/migrations/'));
  const start=ready?'Open '+ready.path+' with '+guide+'. Work on this task only.':
    'No ready changes. Follow README.md, run npm run verify and try the first workflow before adding work.';
  const selected=ready&&tasks[entries.indexOf(ready)];
  put(files,'ACCEPTANCE_CRITERIA.md',['# Review checklist','',start,
    ...(selected?[safe(selected.text),...(selected.checks||[]).map(c=>'- [ ] '+safe(c))]:[]),
    '- [ ] Confirm the original workflow. '+safe(template.presentation?.demo||template.description),
    '- [ ] Exercise an invalid request. Check that saved records still load after restart.',
    '- [ ] Run npm run verify. Record actual results and any failures in PROJECT_MEMORY.md.']);
  put(files,'FIRST_PROMPT.md',['Read PROJECT.md and '+guide+'. '+start,'Check ACCEPTANCE_CRITERIA.md and report results in PROJECT_MEMORY.md.']);
  put(files,'TASKS.md',['# Tasks',...entries.map((e,i)=>'- '+e.status+' / '+e.path+' / '+safe(tasks[i].text)),...(!entries.length?[start]:[])]);
  const index={version:2,acceptance:'ACCEPTANCE_CRITERIA.md',overview:'PROJECT.md',memory:'PROJECT_MEMORY.md',architecture:'ARCHITECTURE.md',
    next:'NEXT_TASK.md',remaining:'IMPLEMENTATION_PLAN.md',agent:plan?.agent||'Codex',guide,tasks:entries,
    ...(plan?{decisions:'DECISIONS.md',verification:'VERIFICATION_REPORT.json'}:{})};
  files.set('CONTEXT_INDEX.json',JSON.stringify(index,null,2)+'\n');
  put(files,'PROJECT.md',['# '+safe(name||plan?.name||template.name),'',
    safe(plan?.description||template.description),'','For '+safe(plan?.audience||template.discovery.audiences.join(', ')),
    '','## What works already','',...included.map(v=>'- '+safe(v)),
    '','## Foundation','',configuration.id+' / React + Express / '+(pg?'PostgreSQL':'SQLite'),
    'Authentication module: '+configuration.modules.auth,'Schema: '+(migrations.join(', ')||'See ARCHITECTURE.md'),
    '','## Run and review','','1. Extract the ZIP and open the folder containing package.json.',
    '2. Follow README.md for environment settings and startup. Keep secrets out of prompts.',
    '3. Try this workflow: '+safe(template.presentation?.demo||template.description),
    '4. Check the test results before editing. See IMPLEMENTATION_PLAN.md for all reviewed work.',
    '','## Next action','',start,
    ...(ready?['',safe(tasks[entries.indexOf(ready)].text)]:[]),
    '','Record completed checks in PROJECT_MEMORY.md. Use CONTEXT_INDEX.json to find relevant files.']);
  put(files,'NEXT_TASK.md',['# Next task','',start,...(selected?[safe(selected.text),...(selected.checks||[]).map(safe)]:[])]);
  if(plan)return ready;
  put(files,'PROJECT_MEMORY.md',['# Project memory','',configuration.id,'Local verification pending.',
    'Append completed changes, checks, decisions and next steps here.']);
  put(files,'ARCHITECTURE.md',['# Application map','',
    'Browser UI -> Express API -> '+(pg?'PostgreSQL':'SQLite'),'',
    ...areas.flatMap(a=>['## '+safe(a.label),...[...a.sources,...a.tests].filter(p=>files.has(p)).map(p=>'- '+p),''])]);
  put(files,'IMPLEMENTATION_PLAN.md',['# Reviewed work','',...entries.map((t,i)=>'- '+t.status+' / '+t.path+' / '+safe(tasks[i].text)),
    ...(!entries.length?[start]:[])]);
  return ready;
}
