import React,{useState,useEffect} from 'react';
import {fields,metrics,columns,key,methods,total,matches,parseUsage,mergeRuns,usageStore} from './usage-history.mjs';
import {downloadArchive} from './archive.mjs';
import './insights.css';

export default function Insights({project=''}){
 const [rows,set]=useState([]),[message,say]=useState(''),[filter,choose]=useState(project),[selected,pick]=useState('');
 async function load(update){
  try{
   set(await usageStore(update));
   if(update){say('Saved on this device.');window.dispatchEvent(new Event('usage-change'))}
   return true;
  }catch(e){say(e.message.startsWith('Duplicate')||e.message.startsWith('Export')?e.message:'Storage unavailable. Check browser permissions.');return false}
 }
 useEffect(()=>{
  const refresh=()=>load();
  refresh();window.addEventListener('usage-change',refresh);
  return ()=>window.removeEventListener('usage-change',refresh);
 },[]);
 const runs=rows.filter(r=>!filter||filter===r.project);
 const base=runs.find(r=>key(r)===selected)??runs[0];
 const last=runs.slice(0,12).reverse(),max=Math.max(1,...last.map(total));
 const sum=fn=>runs.reduce((n,r)=>n+fn(r),0);
 const report=JSON.stringify({version:1,runs});
 const save=async source=>{
  try{return await load(old=>mergeRuns(old,parseUsage(source)))}
  catch{say('Invalid report. Use the template, anonymous IDs, UTC dates and whole counts. Cached input cannot exceed input.');return false}
 };
 return <details id="studio-usage" className="insights"><summary>Token Insights · {runs.length} sessions</summary>
 <p>Enter usage reported by your agent. Input includes cached tokens. Leave cache blank if unknown. Use anonymous IDs only. Local to this browser on this device.</p>
 {!project&&<label>Project filter<select value={filter} onChange={e=>choose(e.target.value)}><option value="">All projects</option>
 {[...new Set(rows.map(r=>r.project))].map(x=><option key={x}>{x}</option>)}</select></label>}
 {project&&<small>Project ID · {project}</small>}
 {!!runs.length&&<>
 <h3>{sum(total).toLocaleString()} reported tokens · {new Set(runs.filter(r=>r.outcome==='passed').map(r=>r.project+'/'+r.task)).size} tasks passed</h3>
 <p>{sum(r=>r.input)} input · {sum(r=>r.output)} output · {sum(r=>r.retries)} retries · {sum(r=>r.seconds)} seconds</p>
 <div className="trend" aria-label="Recent sessions, oldest first">{last.map(r=><button type="button" key={key(r)} title={key(r)+' · '+total(r)} aria-label={key(r)+' '+total(r)+' tokens'} aria-pressed={base===r} style={{height:Math.max(8,100*total(r)/max)+'%'}} onClick={()=>pick(key(r))}/>)}</div>
 <p>{key(base)} · {base.method} · {total(base)} tokens · cached {base.cached??'unknown'}</p>
 {runs.filter(r=>matches(base,r)).map(r=><p key={key(r)}>Against {r.method} session {r.session} · {Math.abs(total(base)-total(r))} tokens {total(base)>total(r)?'more':'fewer'} for the selected run. Same reported conditions.</p>)}
 <details><summary>Highest usage by task</summary>
 {[...new Set(runs.map(r=>r.project+'/'+r.task))].map(id=>{
 const group=runs.filter(r=>r.project+'/'+r.task===id);
 return {id,count:group.reduce((s,r)=>s+total(r),0),retries:group.reduce((s,r)=>s+r.retries,0),failed:group.filter(r=>r.outcome==='failed').length}
 }).sort((a,b)=>b.count-a.count).map(t=><p key={t.id}>{t.id} · {t.count} tokens for this task · {t.retries} retries · {t.failed} failed sessions</p>)}</details>
 <details><summary>Session history and comparisons</summary>
 {runs.map(r=><article key={key(r)}><strong>{key(r)}</strong> · {new Date(r.date).toLocaleString()} · {r.agent} / {r.model} · {r.outcome} · {total(r)} tokens
 <button type="button" onClick={()=>pick(key(r))}>Inspect</button>
 <button type="button" onClick={()=>confirm('Remove this local session?')&&load(old=>old.filter(x=>key(x)!==key(r)))}>Remove session</button></article>)}</details>
 <button type="button" onClick={()=>downloadArchive(report,'USAGE_REPORT.json','application/json')}>Export usage JSON</button>
 </>}
 <details><summary>Record a session</summary>
 <form onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,row=Object.fromEntries(new FormData(form));
  for(const k of metrics)row[k]=row[k]===''?null:Number(row[k]);
  row.date=new Date().toISOString();
  if(await save(JSON.stringify({version:1,runs:[row]}))){form.reset();choose(project||row.project)}
 }}>
 {[...fields,...metrics].map(k=><label key={k}>{k==='seconds'?'Duration in seconds':k+' '+(metrics.includes(k)?'':'ID')}
 <input name={k} required={k!=='cached'} type={metrics.includes(k)?'number':'text'} min={['seconds','input'].includes(k)?1:0} maxLength={64} readOnly={k==='project'&&!!project} defaultValue={k==='project'?filter:k==='retries'?0:''}/></label>)}
 {Object.entries({method:methods,outcome:['pending','failed','passed']}).map(([k,list])=><label key={k}>{k}<select name={k}>{list.map(x=><option key={x}>{x}</option>)}</select></label>)}
 <button>Save usage</button></form></details>
 <button type="button" onClick={()=>downloadArchive(columns.join(',')+'\n','usage.csv','text/csv')}>Get CSV template</button>
 <label>Import usage JSON or CSV<input type="file" accept=".json,.csv" onChange={async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{if(f.size>524288)throw Error();const source=await f.text();const list=parseUsage(source);
   if(project&&list.some(r=>r.project!==project))return say('Different project. Import from Dashboard instead.');
   if(confirm('Save '+list.length+' reported sessions on this device?'))await save(source)
  }catch{say('Check the report format and 512 KiB limit.')}
 }}/></label>
 <p role="status">{message}</p></details>
}
