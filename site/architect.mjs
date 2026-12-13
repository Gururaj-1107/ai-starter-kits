import {customizeLabels} from '../catalog/labels.mjs';
import {addRecords} from './record-generator.mjs';
import {memory,contrast} from './studio.mjs';
import {agents,themes,themed,parseBlueprint} from '../catalog/blueprint.mjs';
import {parseProjectBrief,requirementCoverage,configurationTraits,matchesSetup} from '../catalog/recommend-project.mjs';
import {reviewContext} from '../catalog/handoff.mjs';
import {newDeliveryTask,createDelivery,deliveryPath} from './delivery-plan.mjs';
import {projectPlanPath,createProjectPlan} from './project-plan.mjs';
import {stampProject} from './project-version.mjs';

export const blueprintPath='BLUEPRINT.json';
export const newRow=text=>({text,priority:'required',decision:'auto',area:'',check:'',afterPrevious:false});
export function describe(brief){
  const {requirements,setup}=parseProjectBrief(brief);
  if(!requirements.length||requirements.length>24||requirements.some(r=>r.length>500))throw new Error('Use 1 to 24 requirements with up to 500 characters each.');
  const matches=(re)=>[...new Set(brief.toLowerCase().match(re))].join(', ');
  return {requirements:requirements.map(text=>({...newRow(text),priority:/^(?:prefer|ideally|preferably|would like)\b/i.test(text)?'preferred':/^(optional|nice to have)\b/i.test(text)?'optional':text.endsWith('?')?'clarify':'required'})),
    setup,audience:matches(/\b(students?|hackathon teams?|developers?|small teams?|teachers?|volunteers?)\b/g),
    roles:matches(/\b(faculty|technicians?|administrators?|students?|admins?|managers?|reviewers?|servers?|kitchen|recruiters?|organizers?|judges?|customers?|staff|agents?)\b/g)};
}
export function validatePlan(catalog,value){
  const plan=parseBlueprint(JSON.stringify(value));
  const resolved=catalog.resolve(plan.configuration);
  if(Object.entries(plan.setup).some(([key,v])=>v.startsWith('require:')&&!matchesSetup(configurationTraits(resolved),key,v)))
    throw new Error('The preset does not meet the required setup.');
  if(requirementCoverage(resolved,plan.requirements.filter(r=>r.priority!=='clarify'&&r.decision!=='later').map(r=>r.text)).some(m=>m.forbidden))
    throw Error('Resolve the excluded feature before exporting.');
  if(plan.requirements.some(row=>row.area&&!reviewContext(resolved).some(ctx=>ctx.id===row.area)))
    throw new Error('Choose a valid context area for this preset.');
  return plan;
}
export function planWork(resolved,rows){
  const coverage=requirementCoverage(resolved,rows.map(r=>r.text));
  const areas=reviewContext(resolved);
  const tasks=[];
  const decisions=rows.map((r,i)=>{
    const match=coverage[i];
    const area=r.area||match.featureMatches.find(m=>m.context)?.context.id||areas[0]?.id||'';
    const status=r.priority==='clarify'?'Clarify':r.decision==='later'?'Backlog':
      r.decision==='auto'&&match.status==='included'?'Included':
      (r.priority==='optional'&&r.decision==='auto')||tasks.length>=8?'Backlog':'Build';
    if(status==='Build'){
      const check=r.check||'Demonstrate the change and add a regression test that fails without it.';
      const task=newDeliveryTask({text:r.text,area,checks:[check]},'step-'+(i+1));
      if(r.afterPrevious&&tasks.length)task.prerequisites.push(tasks.at(-1).id);
      tasks.push(task);
    }
    return {...r,status,area,match};
  });
  return {tasks,decisions};
}

export function architecture(files,resolved){
  const context=reviewContext(resolved);
  const paths=[...files.keys()];
  const routes=[],tables=[];
  for(const [path,source] of files){
    if(path.endsWith('.mjs')&&!path.startsWith('tests/')){
      for(const [,verb,url] of source.matchAll(/\b(?:app|router)\.(get|put|post|patch|delete)\(\s*['"]([^'"]+)['"]/g))
        routes.push({name:verb.toUpperCase()+' '+url,files:[path]});
    }
    if(path.endsWith('.sql'))for(const [,name,body] of source.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?(\w+)["`]?\s*\(([^;]+)\)/gi)){
      tables.push({name,files:[path],links:[...new Set([...body.matchAll(/REFERENCES\s+"?(\w+)/gi)].map(m=>m[1]))]});
    }
  }
  const group=(name,pattern)=>({name,files:paths.filter(p=>pattern.test(p))});
  const system=[group('Browser',/\.(tsx|ts|css)$/),group('API',/server\.mjs$|^features\/(?!check).*mjs$/),
    group('Database',/\.sql$/),group('Tests',/^tests\/|check\.mjs$/)].filter(g=>g.files.length);
  const related=node=>{
    const contexts=context.filter(c=>c.sources.some(p=>node.files.includes(p))||c.tests.some(p=>node.files.includes(p)));
    return {...node,tests:[...new Set((contexts.length?contexts:context).flatMap(c=>c.tests))].filter(p=>files.has(p)),
      dependencies:[...new Set(node.files.flatMap(p=>[...files.get(p).matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m=>m[1]))) ]};
  };
  return {System:system.map(related),Database:tables.map(related),Requests:routes.map(related)};
}

const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const markdown=text=>text.replace(/[\\`*_\[\]<>|#!]/g,'\\$&');
export function blueprintMarkdown(plan,resolved){
  const {decisions}=planWork(resolved,plan.requirements);
  return ['# '+markdown(plan.name),'',markdown(plan.description),'','Preset '+plan.configuration,
    'Audience '+markdown(plan.audience),'Roles '+markdown(plan.roles),'Agent '+plan.agent,
    ...Object.entries(plan.setup).map(([key,v])=>key+' '+v),'','## Requirements','',
    ...decisions.map(r=>'- '+r.status+' ('+r.priority+') / '+markdown(r.text)+(r.check?' / '+markdown(r.check):'')),''].join('\n');
}

export async function buildPlan(catalog,value,prepare){
  const plan=validatePlan(catalog,value);
  const resolved=catalog.resolve(plan.configuration);
  const {tasks,decisions}=planWork(resolved,plan.requirements);
  const base=await prepare(plan.configuration,tasks);
  const files=new Map(base);

  for(const path of ['package.json','package-lock.json']){
    const meta=JSON.parse(base.get(path));
    meta.name=plan.slug;
    if(meta.packages?.[''])meta.packages[''].name=plan.slug;
    if(path==='package.json')meta.description=plan.description;
    files.set(path,JSON.stringify(meta,null,2)+'\n');
  }
  let html=base.get('index.html').replace(/<title>[^<]*<\/title>/,()=>'<title>'+escape(plan.name)+'</title>');
  if(themed.includes(resolved.template.id)){
    const accent=themes[plan.theme];
    if(contrast(accent)<4.5)throw Error('Choose a higher contrast accent.');
    let css='body{margin:0;background:'+(plan.dark?'#142031':'#f4f7fb')+'}body main,body aside{background:#f4f7fb;color:#142743}body .project-brand{color:white;background:'+accent+';padding:1.5rem 6%;font:1rem/1.5 system-ui}body .project-brand strong{display:block;font-size:1.7rem}body button:not(:disabled){background:'+accent+';color:white}';
    html=html.replace('</head>','<link rel="stylesheet" href="/project-theme.css"></head>').replace('<body>',()=>'<body><div class="project-brand"><strong>'+escape(plan.name)+'</strong>'+escape(plan.description)+'</div>');
    if(plan.studio){
      const {font,nav,entity,samples}=plan.studio;
      css+='body,body .project-brand{font-family:'+font+'}body .project-samples{padding:1rem 6%;background:'+ (plan.dark?'#182438;color:white':'white;color:#142743')+'}';
      if(!plan.studio.models)html=html.replace('<div id="root">',()=>'<details class="project-samples"><summary>'+escape(nav)+'</summary><strong>'+escape(entity)+'</strong><ul>'+samples.map(v=>'<li>'+escape(v)+'</li>').join('')+'</ul></details><div id="root">');
    }
    css+='body :is(input,select,textarea,button){font:inherit}body :is(input,select,textarea){accent-color:'+accent+'}body :focus-visible{outline:3px solid #ed9e15;outline-offset:3px}body :is(th,legend){font-weight:700}';
    if(plan.dark)css+='body #root :is(main,section,article,aside,form,fieldset,header,nav,table,tr,th,td),body main,body aside,body #records :is(section,table,tr,th,td,form){background:#182438;color:#f5f7fa;border-color:#52647e}body :is(#root,#records) :is(h1,h2,h3,h4,p,label,legend,small,summary,li,strong){color:#f5f7fa}body :is(#root,#records) :is(input,select,textarea){background:#101d32;color:#fff;border-color:#8293ae}body :is(#root,#records) a{color:#9cd6ff}';
    files.set('project-theme.css',css);
  }
  files.set('index.html',html);
  if(plan.studio?.models&&!themed.includes(resolved.template.id))throw Error('Choose a customizable starter.');
  customizeLabels(files,resolved.template.id,plan.studio?.labels);
  addRecords(files,plan,resolved.template.id);
  const graph=architecture(files,resolved);
  files.set(blueprintPath,JSON.stringify(plan));
  files.set('BLUEPRINT.md',blueprintMarkdown(plan,resolved));
  files.set('ARCHITECTURE.md',['# '+resolved.template.name,'',...Object.entries(graph).flatMap(([title,nodes])=>['## '+title,'',
    ...nodes.map(n=>'- '+n.name+' / '+n.files.join(', ')+(n.links?.length?' references '+n.links.join(', '):'')),''])].join('\n'));
  const guide=agents[plan.agent];
  files.set('README.md','# '+markdown(plan.name)+'\n\n'+markdown(plan.description)+'\n\n'+
    'Start with PROJECT_PLAN.md for setup. See ARCHITECTURE.md and IMPLEMENTATION_PLAN.md for unfinished work. Agent guide in '+guide+'.\n\n'+base.get('README.md'));
  files.set('IMPLEMENTATION_PLAN.md',['# Remaining work','',...tasks.flatMap((task,i)=>['## '+task.id+' / prompts/task-'+(i+1)+'.md',
    markdown(task.text),'Context '+task.area,'Requires '+(task.prerequisites.join(', ')||'no prior step'),...task.checks.map(c=>'- [ ] '+markdown(c)),'']),
    '## Deferred decisions',...decisions.filter(r=>['Backlog','Clarify'].includes(r.status)).map(r=>'- '+r.status+' / '+markdown(r.text)),''].join('\n'));
  files.set(projectPlanPath,createProjectPlan(resolved,plan.name,tasks,0));
  if(tasks.length)files.set(deliveryPath,JSON.stringify(createDelivery(plan.configuration,tasks,tasks[0].id),null,2));
  if(guide!=='AGENTS.md'){
    files.set(guide,(plan.agent==='Cursor'?'---\nalwaysApply: true\n---\n':'')+base.get('AGENTS.md'));
    files.delete('AGENTS.md');
    for(const [path,source] of files)if(path.startsWith('prompts/')||path===projectPlanPath)
      files.set(path,source.replaceAll('`AGENTS.md`','`'+guide+'`'));
  }
  const team=await memory(files,plan,tasks,guide);
  const contextIndex={overview:'PROJECT_MEMORY.md',architecture:'ARCHITECTURE.md',decisions:'DECISIONS.md',next:'NEXT_TASK.md',remaining:'IMPLEMENTATION_PLAN.md',verification:'VERIFICATION_REPORT.json',tasks:team.team.map(t=>({id:t.id,path:t.path,sources:t.paths}))};
  files.set('CONTEXT_INDEX.json',JSON.stringify(contextIndex,null,2)+'\n');
  files.set(guide,files.get(guide)+'\nUse CONTEXT_INDEX.json to locate one active task and its sources. Skip unrelated prompts.\n');
  const changed=[...new Set([...base.keys(),...files.keys()])].filter(p=>files.get(p)!==base.get(p));
  return {files:await stampProject(files,base),graph,tasks,guide,plan,changed,...team};
}
