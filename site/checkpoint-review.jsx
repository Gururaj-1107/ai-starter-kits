import React,{useState} from 'react';
import {restoreCheckpoint,checkpointLimit,compareCheckpoints} from './resume-review.mjs';
export function CheckpointReview({opened}){
 const [versions,set]=useState([null,null]);
 const [error,warn]=useState('');
 return <details><summary>Compare two checkpoints</summary>
 {[0,1].map(i=><label key={i}>{i?'Newer':'Older'} checkpoint<input type="file" accept=".json" onChange={async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  warn('');set(values=>values.map((v,n)=>n===i?null:v));
  try{
   if(file.size>checkpointLimit)throw Error('Checkpoint exceeds 128 KiB.');
   const value=await restoreCheckpoint(opened,await file.text());
   set(values=>values.map((v,n)=>n===i?value:v));
  }catch(e){warn(e.message);}
 }}/></label>)}
 {error&&<p role="alert">{error}</p>}
 {versions.every(Boolean)&&<><ul>{compareCheckpoints(...versions.map(v=>v.draft)).map(item=><li key={item}>{item}</li>)}</ul>
 <p>Review before resuming / {versions[1].stale.map(x=>x.path).join(', ')||'No stale selections'}</p></>}
 </details>;
}
