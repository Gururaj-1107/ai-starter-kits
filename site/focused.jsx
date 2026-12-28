import './focused.css';
import React,{useMemo,useState} from 'react';
import {inventory,identity} from './task-review.mjs';
import {modes,focused,agents} from './focused.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
export default function Focused({prepared,preferences,configure,files,initial,current,opened,changes}){
 const {agent,limit}=preferences;
 const choose=agent=>configure({...preferences,agent}),budget=limit=>configure({...preferences,limit});
 const [sections,toggle]=useState(false);
 const [reference,resume]=useState(null);
 const project=identity(opened),root=opened.root??'';
 async function read(file){
  resume(null);if(!file)return;
  try{
   if(file.size>650000)throw Error();
   const r=JSON.parse(await file.text());
   const hashes=inventory.parse(r.hashes);
   if(r.version!==1||r.agent!==agent||r.project!==project||r.root!==root||!Array.isArray(r.included)||!r.included.every(p=>Object.hasOwn(hashes,p)))throw Error();
   if(confirm('Confirm this is the same project and agent conversation, and you supplied the previous packet.'))resume({...r,hashes});
  }catch{say('Choose SELECTION.json for this starter, folder and agent. All files remain eligible.')}
 }
 const [mode,set]=useState(prepared?.mode??'Add feature'),[task,edit]=useState(prepared?.text??initial),[manual,select]=useState(null);
 const [solution,note]=useState(''),[msg,say]=useState('');
 const result=useMemo(()=>{
  try{return focused(files,mode,task,limit,manual,solution,{agent,current,reference,changes,sections})}catch(e){return {error:e.message}}
 },[files,mode,task,limit,manual,solution,agent,current,reference,changes,sections]);
 return <div className="focus-tool">
 <label>Coding agent<select value={agent} onChange={e=>{choose(e.target.value);resume(null)}}>{Object.keys(agents).map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Continue from SELECTION.json<input type="file" accept=".json" onChange={e=>{read(e.target.files[0]);e.target.value=''}}/></label>
 {reference&&<button type="button" onClick={()=>resume(null)}>Start fresh</button>}
 <label>Task mode<select value={mode} onChange={e=>{set(e.target.value);select(null)}}>{Object.keys(modes).map(k=><option key={k}>{k}</option>)}</select></label>
 <label>{mode==='Fix bug'?'Error and steps to reproduce':'Requested change or goal'}<textarea maxLength={1600} value={task} onChange={e=>{edit(e.target.value);select(null)}}/></label>
 {initial&&task!==initial&&<button type="button" onClick={()=>{edit(initial);select(null)}}>Use current checkpoint task</button>}
 <label>Optional accepted solution<textarea maxLength={3200} value={solution} onChange={e=>note(e.target.value)}/></label>
 <label>Task context token limit<select value={limit} onChange={e=>budget(+e.target.value)}>{[500,1000,2000,4000,8000,16000].map(n=><option key={n}>{({1000:'Compact',4000:'Balanced',8000:'Detailed'})[n]} {n}</option>)}</select></label>
 {result.error?<p>{result.error}</p>:<>
 <label><input type="checkbox" checked={sections} onChange={e=>toggle(e.target.checked)}/> Use relevant sections only</label>
 <meter min="0" max={limit} value={Math.min(limit,result.count)} aria-label="Context budget used"/>
 <p>{result.count} / {limit} tokens · Whole file selection {result.whole} · Relevant sections {result.parts}</p>
 <p>Estimated prompt input · {result.count} tokens · All eligible source {result.full??'unavailable'} · Agent totals vary.</p>
 {result.skipped.length>0&&<p>Already supplied · {result.skipped.join(', ')}</p>}
 {result.repeated.length>0&&<p>Identical file contents · {result.repeated.join(', ')}. Review before removing duplicates.</p>}
 {result.full>result.count&&<p>{result.full-result.count} fewer estimated input tokens than all eligible files.</p>}
 <button type="button" onClick={()=>select(result.paths.filter(p=>!result.repeated.includes(p)))}>Exclude duplicate contents</button>
 <button type="button" onClick={()=>select(null)}>Reset selection</button>
 <details><summary>Review file selection · {result.included.length} included, {result.blocked.length} blocked</summary>
 {result.rows.map(({path,why})=><label key={path}><input type="checkbox" checked={result.paths.includes(path)} onChange={e=>select(e.target.checked?[...result.paths,path]:result.paths.filter(p=>p!==path))}/>{path} · {result.included.includes(path)?'Included':result.skipped.includes(path)?'Previously supplied':result.paths.includes(path)?'Excluded by size, safety or budget':'Excluded'} · {why}</label>)}
 </details>
 <details><summary>Review exact prompt and files</summary><pre>{result.packet}</pre></details>
 {result.count>limit?<p>Shorten the instructions or raise the budget.</p>:<>
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(result.packet);say('Copied')}catch{say('Select the preview text to copy it.')}}}>Copy focused context</button>
 <button type="button" disabled={!current} onClick={()=>downloadArchive(archiveProject(new Map([['PROMPT.txt',result.packet],['SELECTION.json',JSON.stringify({version:1,agent,project,root,hashes:current,included:[...(sections?[]:result.included),...result.skipped],mode,paths:result.included,tokens:result.count})]])),'task-context.zip')}>Download task bundle</button></>}
 </>}<p role="status">{msg}</p></div>
}
