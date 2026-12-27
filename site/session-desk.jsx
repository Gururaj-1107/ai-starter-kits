import React,{useMemo,useState} from 'react';
import {workspace,localWorkspace,analyze,plan,states} from './workspace18.mjs';
import {identity} from './task-review.mjs';
import {usageStore} from './usage-history.mjs';
import {downloadArchive} from './archive.mjs';
import {focused} from './focused.mjs';
import {impact} from './impact.mjs';
import './session-desk.css';

const save=(name,data)=>downloadArchive(JSON.stringify(data),name+'.json','application/json');
export function SessionDesk({opened,session,fields,current,draft,draftRef,graph,changes,previous,preferences,prepare}){
 const record=opened.workspace;
 const [goal,edit]=useState(record?.goal??''),[tasks,set]=useState(record?.tasks??[]),[msg,say]=useState(''),[focus,pick]=useState('');
 const {files,standalone,project}=opened;
 const related=useMemo(()=>analyze(files,previous,changes,graph),[files,previous,changes,graph]);
 const root=opened.root??'';
 const value={version:1,project:session,key:identity(opened),root,stack:graph.stack,time:Date.now(),name:fields.name,
  notes:fields,hashes:current,goal,tasks,draft,...preferences,runs:[]};
 if(draftRef)draftRef.current=current?value:null;
 const test=standalone?.kit.test??(project?'npm test':'Use the verified check commands in the project README.');
 // Avoid tokenizing the whole project on every keystroke or status change.
 const prompts=JSON.stringify(tasks.map(({title,check})=>[title,check]));
 const request=useMemo(()=>({prompts,goal,test,current,changes,preferences,files}),[prompts,goal,test,current,changes,preferences,files]);
 const [estimates,report]=useState(null);
 const work=estimates?.request===request?estimates.rows:[];
 React.useEffect(()=>{
  const rows=[],items=JSON.parse(prompts);
  if(!items.length)return;
  function next(){
   const [title,check]=items[rows.length];
   const text=[goal,title,'Acceptance check',check,'Verify',test].join('\n');
   try{
    const mode=/tests/i.test(title)?'Write tests':/interface/i.test(title)?'Improve UI':/persist/i.test(title)?'Database change':'Add feature';
    const result=focused(files,mode,text,preferences.limit,null,'',{current,changes,agent:preferences.agent,estimateOnly:true});
    rows.push({mode,text,selected:result.included,count:result.count,full:result.full});
   }catch{rows.push(null)}
   report({request,rows:[...rows]});
   if(rows.length<items.length)timer=setTimeout(next,16);
  }
  let timer=setTimeout(next,220);
  return ()=>clearTimeout(timer);
 },[request]);
 const overlap=[...new Set(work.flatMap(r=>r?.selected??[]))].filter(path=>work.filter(r=>r?.selected.includes(path)).length>1);
 async function persist(action){
  try{
   if(action==='changes'){save('CHANGE_REPORT',{version:1,project:session,changes:related});say('Change report downloaded.');return}
   const runs=(await usageStore()).filter(r=>r.project===session);
   if(action==='efficiency'){
    save('EFFICIENCY_REPORT',{version:1,project:session,estimatedInput:tasks.map((t,i)=>({id:t.id,selected:work[i]?.count,full:work[i]?.full})),overlap,reported:runs});
    say('Efficiency report downloaded.');return;
   }
   const data=workspace.parse({...value,runs:action==='export'?runs:[]});
   if(action==='export')save('WORKSPACE',data);
   else{await localWorkspace(data);window.dispatchEvent(new Event('studio-saved'))}
   say(action==='export'?'Workspace backup downloaded.':'Workspace saved locally.');
  }catch{say('Check for private notes, unsupported data or unavailable browser storage. No save was confirmed.')}
 }
 const active=focus||related[0]?.path||graph.entries[0]||graph.paths[0];
 const row=related.find(c=>c.path===active);
 const edges=row?.related??[...new Set([...(graph.links.get(active)??[]),...graph.paths.filter(p=>graph.links.get(p)?.includes(active))])];
 function patch(id,change){set(tasks.map(t=>t.id===id?{...t,...change}:t))}
 return <section className="insights desk18">
 <small>PROJECT WORKSPACE</small><h3>What's next?</h3>
 <p>{tasks.filter(t=>t.state==='Completed').length} of {tasks.length} tasks complete · {related.length} file changes</p>
 <progress max={tasks.length||1} value={tasks.filter(t=>t.state==='Completed').length}/>
 <details><summary>Explore dependencies and impact</summary>
 <label>Explore file<select value={active||''} onChange={e=>pick(e.target.value)}>
 {[...new Set([...related.map(c=>c.path),...graph.paths])].map(p=><option key={p}>{p}</option>)}</select></label>
 {active&&<div className="edges18"><strong>{active}</strong><span aria-hidden="true">↔</span>
 <div>{edges.length?edges.map(p=><button type="button" key={p} onClick={()=>pick(p)}>{p}</button>):'No confirmed links'}</div></div>}
 <p>Links use static imports or matching API paths. {graph.unknown.get(active)?.length??0} unresolved references. Other relationships may be unknown.</p>
 {related.map(c=><article key={c.path}><button type="button" onClick={()=>pick(c.path)}>{c.path}</button>
 {c.kind} · Suggested area · {c.category}<p>{c.check}</p>{!!c.tests.length&&<p>Related checks · {c.tests.join(", ")}</p>}{[...c.routes,...c.versions].map(s=><small key={s}>{s} </small>)}</article>)}
 <button type="button" onClick={()=>persist('changes')}>Download change report</button></details>
 <label>Feature goal<textarea value={goal} maxLength={360} onChange={e=>{edit(e.target.value);say('')}}/></label>
 <button type="button" disabled={!goal.trim()} onClick={()=>{if(!tasks.length||confirm('Replace these tasks?'))set(plan(goal.trim(),graph).tasks)}}>Suggest next tasks</button>
 {!!tasks.length&&<><p>Review these suggestions in order. Check what already exists in {[...impact(graph,goal).keys()].slice(0,4).join(', ')||'the project guide'}.</p>
 <p>Verification · {test}</p>
 {tasks.map((t,i)=><details key={t.id}><summary>{i+1}. {t.title} · {t.state}</summary>
 {['title','check','evidence'].map(k=><label key={k}>{k==='title'?'Remaining work':k==='check'?'Success condition':'Verification notes'}
 <input maxLength={350} value={t[k]} onChange={e=>patch(t.id,{[k]:e.target.value,state:t.state==='Completed'?'Ready for verification':t.state})}/></label>)}
 <label>Task status<select value={t.state} onChange={e=>patch(t.id,{state:e.target.value})}>{states.map(s=><option key={s} disabled={s==='Completed'&&(!t.evidence.trim()||!t.title.trim()||!t.check.trim())}>{s}</option>)}</select></label>
 <small>Record verification notes to mark complete. Status is self-reported. Task ID · {t.id}</small>
 <p>{work[i]?work[i].count+' estimated input tokens · '+(work[i].selected.join(', ')||'instructions only'):i>=work.length?'Estimating input…':'Check for sensitive text.'}</p>
 <button type="button" disabled={!work[i]||!t.title.trim()||!t.check.trim()} onClick={()=>prepare(work[i])}>Review this task with AI context</button>
 <button type="button" onClick={()=>set(tasks.filter(x=>x!==t))}>Remove task</button></details>)}
 {!!overlap.length&&<p>Repeated source candidates · {overlap.join(', ')}. Use a receipt only if continuing the same conversation.</p>}
 <button type="button" disabled={work.length!==tasks.length||work.some(t=>!t)} onClick={()=>persist('efficiency')}>Download efficiency report</button></>}
 <p>Save notes, tasks and file fingerprints without source. The backup includes reported usage. Keep notes free of secrets.</p>
 <button disabled={!current} type="button" onClick={()=>persist('save')}>Save workspace locally</button>
 <button disabled={!current} type="button" onClick={()=>persist('export')}>Download workspace backup</button>
 <p role="status">{msg}</p></section>
}
