import {routeHref} from './routes.mjs';
import {labels} from '../catalog/labels.mjs';
import {RecordEditor} from './record-editor.jsx';
import React,{useState} from 'react';
import {analyzeBrief,contrast,defaults,integrate,ready,issue,teamPrompt,taskStatus} from './studio.mjs';
import {themes} from '../catalog/blueprint.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';

export function Insights({rows}){
 const scope=analyzeBrief(rows);
 const weight=rows.filter(r=>r.priority==='required').length+scope.Roles.length+scope.Workflows.length;
 return <section className="arc-block"><h3>Detected project scope</h3>
 <p>{weight>10?'Large':weight>4?'Moderate':'Small'} scope estimate based on required rows, roles and workflows.</p>
 {scope.Roles.length>1&&<p>Review sign-in and per-role access before sharing data.</p>}
   {Object.entries(scope).map(([k,list])=>list.length?<p key={k}><strong>{k}</strong> / {list.join(', ')}</p>:null)}
   <p>Check each requirement below. Split mixed requests before matching. Questions are suggestions only.</p>
 </section>;
}
export function Customizer({plan,patch,starter}){
 const [mobile,size]=useState(false);
 const [history,save]=useState([]),[future,redo]=useState([]);
 const {studio:s}=plan;
 const apply=values=>{save([...history.slice(-29),plan]);redo([]);patch(values);};
 const edit=values=>apply({studio:{...s,...values}});
 return <>
   <div className="arc-actions">
     <button onClick={()=>size(!mobile)}>{mobile?'Desktop preview':'Phone preview'}</button>
     <button disabled={!history.length} onClick={()=>{redo([...future,plan]);patch(history.at(-1));save(history.slice(0,-1));}}>Undo</button>
     <button disabled={!future.length} onClick={()=>{save([...history,plan]);patch(future.at(-1));redo(future.slice(0,-1));}}>Redo</button>
     <button onClick={()=>apply({theme:'Ocean',dark:false,studio:{...s,font:defaults.font,nav:defaults.nav,entity:defaults.entity,models:undefined,labels:undefined,samples:defaults.samples}})}>Reset style</button>
   </div>
   <div style={{maxWidth:mobile?300:'100%',fontFamily:s.font,background:plan.dark?'#182438':'#fff',color:plan.dark?'white':'#142743',border:'1px solid #dedad2'}}>
    <div style={{padding:18,background:themes[plan.theme],color:'white'}}><strong style={{fontSize:24,display:'block'}}>{plan.name}</strong>{plan.description}</div>
    <details open style={{padding:12}}><summary>{s.nav}</summary><strong>{s.entity}</strong><ul>{s.samples.map((v,i)=><li key={i}>{v}</li>)}</ul></details>
   </div>
   <p>Header contrast {contrast(themes[plan.theme]).toFixed(1)} to 1. Enable saved records to load the examples into a separate table. Otherwise examples stay in the guide.</p>
   <label>Accent<select value={plan.theme} onChange={e=>apply({theme:e.target.value})}>{Object.keys(themes).map(t=><option key={t}>{t}</option>)}</select></label>
   <label>Typeface<select value={s.font} onChange={e=>edit({font:e.target.value})}>{['system-ui','Georgia','monospace'].map(t=><option key={t}>{t}</option>)}</select></label>
   <label className="arc-line"><input type="checkbox" checked={plan.dark} onChange={e=>apply({dark:e.target.checked})}/>Dark background</label>
   <label>Guide navigation label<input maxLength="40" value={s.nav} onChange={e=>edit({nav:e.target.value})}/></label>
   <label>Record label<input maxLength="40" value={s.entity} onChange={e=>edit({entity:e.target.value})}/></label>
   <label>Example records, one per line (up to five)<textarea value={s.samples.join('\n')} onChange={e=>edit({samples:e.target.value.split('\n')})}/></label>
   <details><summary>Rename starter labels and actions</summary>
    <p>Edit the built-in interface. Stored field names and integrations stay unchanged.</p>
    {labels[starter].map(key=><label key={key}>{key}<input maxLength={60} value={s.labels?.[key]??key} onChange={e=>edit({labels:{...s.labels,[key]:e.target.value}})}/></label>)}
   </details>
   <RecordEditor starter={starter} s={s} edit={edit} mobile={mobile}/>
 </>;
}

export function Team({result}){
 const {files,guide,manifest,team,plan}=result;
 const [state,set]=useState({}),[pending,review]=useState(null),[error,warn]=useState('');
 const report=tasks=>({version:1,planId:manifest.planId,tasks});
 const blank=t=>state[t.id]??{id:t.id,owner:t.owner,result:'pending',note:''};
 const [budget,limit]=useState(4000),[measurement,show]=useState('');
 const planText=['# Team plan',plan.name,manifest.planId,...team.map(t=>taskStatus(t,state,team)+'\n'+teamPrompt(t,team))].join('\n\n');
 async function pack(t){
   warn('');
   try{
   const {measure}=await import('./packet.mjs');
   const m=measure({files,paths:t.paths,prompt:teamPrompt(t,team),limit:budget});
   if(m.count>budget)throw Error('Shorten the task instructions or increase the budget.');
   show(t.id+' · Estimated input '+m.count+' tokens'+(m.full?' vs '+m.full+' with eligible source':'')+'. Only FOCUSED_PROMPT.md is measured. Agent outputs and tools excluded.'+(m.blocked.length?' Omitted files: '+m.blocked.join(', '):''));
   const data=new Map([['FOCUSED_PROMPT.md',m.packet],[guide,files.get(guide)],[t.path,files.get(t.path)],['ISSUE.md',issue(t)],['progress.json',JSON.stringify(report([blank(t)]),null,2)]]);
   downloadArchive(archiveProject(data),plan.slug+'-'+t.id+'.zip');
   }catch(e){warn(e.message)}
 }
 if(!team.length)return null;
 return <section className="arc-block"><h3>Team handoffs</h3>
   <p>Share the starter separately. Each task ZIP contains its instructions, issue checklist and progress form. Reports are self-reported. Check the evidence before accepting them.</p>
   <p>{team.filter(t=>taskStatus(t,state,team)==='Completed').length} of {team.length} completed · {team.filter(t=>taskStatus(t,state,team)==='Blocked').length} blocked. Set contributors and responsibilities in your project plan. Prepare a shared ZIP in <a href={routeHref('open')}>Continue project</a> before splitting work.</p>
   <button onClick={()=>downloadArchive(planText,'TEAM_PLAN.md','text/markdown')}>Download team plan</button>
   <label>Task prompt budget<select value={budget} onChange={e=>limit(Number(e.target.value))}>{[2000,4000,8000].map(v=><option key={v}>{v}</option>)}</select></label>
   <p role="status">{measurement}</p>
   {team.map((t,i)=>{
     const shared=t.paths.filter(p=>team.some(o=>o.id!==t.id&&o.paths.includes(p)));
     const row=blank(t);
     return <details key={t.id}><summary>{i+1}. {t.owner} / {taskStatus(t,state,team)} / {t.text}</summary>
       <p>Included context references / {t.paths.join(', ')}</p>
       {shared.length>0&&<p>Coordinate shared files, especially API, database and authentication changes / {shared.join(', ')}</p>}
       <pre>{issue(t)}</pre>
       <label>Supporting evidence<input maxLength={400} value={row.note} onChange={e=>set({...state,[t.id]:{...row,note:e.target.value,result:'pending'}})}/></label>
       <label>Check outcome<select value={row.result} onChange={e=>set({...state,[t.id]:{...row,result:e.target.value}})}>
         <option>pending</option><option value="started">In progress</option><option disabled={!row.note.trim()||!ready(t,state,team)}>passed</option><option>failed</option>
       </select></label>
       <button disabled={!ready(t,state,team)} onClick={()=>pack(t)}>Download task {i+1}</button>
     </details>;
   })}
   <button onClick={()=>downloadArchive(JSON.stringify(report(team.map(blank)),null,2),'progress.json','application/json')}>Export progress</button>
   <label>Import progress report<input type="file" accept=".json" onChange={async e=>{
     const f=e.target.files?.[0];e.target.value='';if(!f)return;
     warn('');review(null);
     try{
       if(f.size>32768)throw Error('Report too large.');
       review(integrate(state,JSON.parse(await f.text()),manifest));
     }catch{warn('The report is too large, invalid or belongs to another plan.');}
   }}/></label>
   {error&&<p role="alert">{error}</p>}
   {pending&&<div><h4>Review incoming progress</h4>
     {Object.values(pending.changes).map(r=><p key={r.id}>{r.id} / {r.result} / {r.note} {pending.conflicts.includes(r.id)&&'Conflicts with local evidence'}</p>)}
     <button onClick={()=>{set({...state,...pending.changes});review(null);}}>Accept incoming results</button>
     <button onClick={()=>review(null)}>Keep local results</button></div>}
 </section>;
}
