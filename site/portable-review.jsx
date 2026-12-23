import {SectionPicker} from './section-picker.jsx';
import React,{useState,useEffect} from 'react';
import {eligible,suggest,followup} from './portable.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';

export function Sources({files,paths,select,context,objective=context,changed=[],previous,budget}){
 const [active,setActive]=useState(false);
 const [localLimit,setLimit]=useState(4000);
 const limit=budget??localLimit;
 const [count,setCount]=useState(null);
 const text=[context,...paths.map(path=>{
   const v=files.get(path);
   return typeof v==='string'?v:v?new TextDecoder().decode(v):'';
 })].join('\n');
 useEffect(()=>{
   let active=true;
   setCount(null);
   const timer=setTimeout(()=>{
     if(text.length>64000){setCount(-1);return}
     import('./tokenizer.mjs').then(({inputTokens})=>{if(active)setCount(inputTokens(text))})
       .catch(()=>{if(active)setCount(-1)});
   },350);
   return ()=>{active=false;clearTimeout(timer)};
 },[text]);
 return <details className="source-budget" onToggle={e=>{if(e.target===e.currentTarget)setActive(e.currentTarget.open)}}><summary>Review AI context · {paths.length} files{count>limit?' · Over budget':count<0?' · Estimate unavailable':''}</summary>
   <p>Only file paths appear in the prompt. The estimate includes the handoff and selected source if read in full.</p>
   {eligible(files).map(p=><label key={p} style={{display:'block',overflowWrap:'anywhere'}}>
     <input type="checkbox" style={{width:'auto'}} checked={paths.includes(p)}
       onChange={e=>select(e.target.checked?[...paths,p]:paths.filter(x=>x!==p))}/> {p}</label>)}
   {!budget&&<label>Input budget<select value={limit} onChange={e=>setLimit(Number(e.target.value))}>
    {[2000,4000,8000].map(n=><option key={n}>{n}</option>)}</select></label>}
   <p role="status">{count===null?'Estimating…':count<0?'Estimate unavailable. Check file sizes before sharing.':count+' estimated input tokens'+(count>limit?' · Over budget. Review selected files. Nothing was dropped.':'')}</p>
 {active&&<SectionPicker previous={previous} changed={changed} files={files} paths={paths} task={objective} context={context} limit={limit}/>}
 </details>
}

export function ContinueKit({review,files,verification}){
 const {kit,changes,legacy}=review;
 const [task,setTask]=useState(''),[check,setCheck]=useState(''),[done,setDone]=useState('');
 const [manual,select]=useState(null);
 const paths=manual??suggest(files,task);
 const next=task.trim()&&check.trim()&&paths.length?followup(kit,done,task,check,paths):null;
 if(next)next.set('NEXT_TASK.md',next.get('NEXT_TASK.md')+'\nReported local checks · '+verification.status+'\n');
 return <section><h3>{kit.name} · {kit.runtime}</h3>
 {legacy?<p>Inspection only. No compatible baseline. Use the general file review below.</p>:<>
 <p>Compared with the included baseline snapshot. This local comparison does not certify origin.</p>
 <ul>{changes.map(({path,kind})=><li key={path}>{kind} · {path}</li>)}</ul>
 {!changes.length&&<p>No file changes detected.</p>}
 <details className="advanced-handoff"><summary>Quick single-file handoff</summary>
 <label>Completed work<textarea maxLength={900} value={done} onChange={e=>setDone(e.target.value)}/></label>
 <label>Next change<textarea maxLength={450} value={task} onChange={e=>{setTask(e.target.value);select(null)}}/></label>
 <label>Expected result<input maxLength={450} value={check} onChange={e=>setCheck(e.target.value)}/></label>
 {!paths.length&&<p>Select source files below to continue.</p>}
 <Sources objective={task+" "+check} files={files} paths={paths} select={select} context={next?.get('NEXT_TASK.md')??''}/>
 {next&&<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{next.get('NEXT_TASK.md')}</pre>}
 <button className="primary" disabled={!next} onClick={()=>downloadArchive(archiveProject(next),kit.id+'-handoff.zip')}>Download next task</button>
 <p>Extract NEXT_TASK.md beside your existing source. Ask your agent to implement that file. Your original files stay untouched.</p>
 </details>
 </>}</section>
}
