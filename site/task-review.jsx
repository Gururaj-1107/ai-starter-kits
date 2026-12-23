import React,{useEffect,useState} from 'react';
import {useRecoveryWorker} from './recovery.jsx';
import {baseline,identity} from './task-review.mjs';
import {changePreview} from './resume-review.mjs';

import {checkpoint} from './checkpoints.mjs';

function Detail({row,before,after}){
 const [diff,set]=useState(null);
 const [names,show]=useState([]);
 return <details onToggle={async e=>{
  if(!e.target.open||diff!==null)return;
  set(changePreview(before,after)??'No bounded text comparison available.');
  if(before&&after&&Math.max(before.length,after.length)<160000){
   try{show((await import('./sections.mjs')).changedSymbols(row.path,before,after))}catch{/* fall back to lines */}
  }
 }}>
 <summary>{row.kind} · {row.path}{row.outside?' · Outside expected files':''}{row.reason?' · '+row.reason:''}</summary>
 <p><strong>{row.level} priority · {row.category}</strong> · {row.check}</p>
 {row.related?.length>0&&<p>Related imports · {row.related.slice(0,10).join(', ')}</p>}
 {names.length>0&&<p>Changed declarations · {names.join(', ')}</p>}
 <pre>{diff}</pre>
 </details>
}
export function TaskReview({opened,current,reference,select,review,previous,keep}){
 const [error,say]=useState('');
 const [busy,set]=useState(false);
 const key=identity(opened);
 const analyze=useRecoveryWorker();
 useEffect(()=>{say('')},[reference]);
 async function load(file,zip){
  if(!file)return;
  set(true);say('');
  try{
   if(file.size>(zip?16777216:1048576))throw Error();
   if(zip){
    keep(null);
    const source=new Uint8Array(await file.arrayBuffer());
    const expected=reference?.hashes??opened.standalone?.hashes;
    const {previous:old}=await analyze({source,expected,root:opened.root??''});
    keep(old);say("Earlier source matched. Open a modified file to inspect changes.");
   }else{
    const value=JSON.parse(await file.text());
    const item=value.fingerprint?checkpoint.parse(value):baseline.parse(value);
    if(!item.hashes||!(item.key===key||item.fingerprint&&item.key.startsWith(key+'|'+(opened.root??'')+'|'))||
      (item.version===2&&item.root!==(opened.root??'')))throw Error();
    select(item);
   }
  }catch{say(zip?'Choose the unchanged ZIP that matches this reference.':'Choose a task baseline or a saved checkpoint for this project.')}
  finally{set(false)}
 }
 const old=previous??(!reference?opened.baseline?.files:null);
 return <details id="studio-changes" className="health-guide">
 <summary>{opened.external&&!reference?'Compare with an earlier version':'Review AI changes · '+review.changes.length+' changed'}</summary>
 <p>Priority uses file names, declared task scope and static imports. It can miss changes. Review behavior before trusting a result.</p>
 <p>{reference?'Compared with your local reference.':opened.external?'Load a previous handoff to compare this project.':'Compared with the starter baseline.'} Changes can come from any editor. Confirm the scope before accepting edits.</p>
 {reference&&<p>{reference.task||reference.next} {reference.acceptance}</p>}
 <fieldset disabled={busy||!current}><label>Compare task baseline or backup<input type="file" accept=".json" onChange={e=>{load(e.target.files[0],false);e.target.value=''}}/></label>
 {reference&&<button type="button" className="secondary" onClick={()=>select(null)}>{opened.external?'Clear reference':'Use starter baseline'}</button>}
 {(reference||opened.standalone?.hashes)&&<label>Previous project ZIP for line previews and recovery<input type="file" accept=".zip" onChange={e=>{load(e.target.files[0],true);e.target.value=''}}/></label>}
 </fieldset>
 <p role="status">{error}</p>
 <p>{review.unchanged} unchanged · {review.changes.filter(c=>c.outside).length} outside expected files. Only non-private files are compared.</p>
 {review.changes.map(row=><Detail key={row.path+String(!!old)+row.kind} row={row} before={old?.get(row.path)} after={opened.files.get(row.path)}/>)}
 </details>
}
