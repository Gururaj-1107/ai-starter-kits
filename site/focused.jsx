import './focused.css';
import React,{useMemo,useState} from 'react';
import {modes,focused} from './focused.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
export default function Focused({files,initial}){
 const [mode,set]=useState('Add feature'),[task,edit]=useState(initial),[limit,budget]=useState(4000),[manual,select]=useState(null);
 const [solution,note]=useState(''),[msg,say]=useState('');
 const result=useMemo(()=>{
  try{return focused(files,mode,task,limit,manual,solution)}catch(e){return {error:e.message}}
 },[files,mode,task,limit,manual,solution]);
 return <div className="focus-tool">
 <label>Task mode<select value={mode} onChange={e=>{set(e.target.value);select(null)}}>{Object.keys(modes).map(k=><option key={k}>{k}</option>)}</select></label>
 <label>{mode==='Fix bug'?'Error and steps to reproduce':'Requested change or goal'}<textarea maxLength={1600} value={task} onChange={e=>{edit(e.target.value);select(null)}}/></label>
 {initial&&task!==initial&&<button type="button" onClick={()=>{edit(initial);select(null)}}>Use current checkpoint task</button>}
 <label>Optional accepted solution<textarea maxLength={3200} value={solution} onChange={e=>note(e.target.value)}/></label>
 <label>Task context token limit<select value={limit} onChange={e=>budget(+e.target.value)}>{[1000,2000,4000,8000,16000].map(n=><option key={n}>{n}</option>)}</select></label>
 {result.error?<p>{result.error}</p>:<>
 <p>Estimated prompt input · {result.count} tokens · All eligible source {result.full??'unavailable'} · Agent totals vary.</p>
 <button type="button" onClick={()=>select(null)}>Reset selection</button>
 <details><summary>Review file selection · {result.included.length} included, {result.blocked.length} blocked</summary>
 {result.rows.map(({path,why})=><label key={path}><input type="checkbox" checked={result.paths.includes(path)} onChange={e=>select(e.target.checked?[...result.paths,path]:result.paths.filter(p=>p!==path))}/>{path} · {result.included.includes(path)?'Included':result.paths.includes(path)?'Excluded by size, safety or budget':'Excluded'} · {why}</label>)}
 </details>
 <details><summary>Review exact prompt and files</summary><pre>{result.packet}</pre></details>
 {result.count>limit?<p>Shorten the instructions or raise the budget.</p>:<>
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(result.packet);say('Copied')}catch{say('Select the preview text to copy it.')}}}>Copy focused context</button>
 <button type="button" onClick={()=>downloadArchive(archiveProject(new Map([['PROMPT.txt',result.packet],['SELECTION.json',JSON.stringify({mode,paths:result.included,tokens:result.count})]])),'task-context.zip')}>Download task bundle</button></>}
 </>}<p role="status">{msg}</p></div>
}
