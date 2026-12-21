import React,{useState,useEffect} from 'react';
import {fingerprint,readChecks,snapshots,checkpoint,documentation} from './checkpoints.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {Sources} from './portable-review.jsx';
import {suggest} from './portable.mjs';

export function Checkpoints({opened}){
 const {files,standalone,project}=opened,kit=standalone?.kit;
 const key=kit?.id??project?.configuration;
 const [history,show]=useState([]),[hash,identify]=useState(''),[message,say]=useState('');
 const [fields,set]=useState({name:kit?.name??key,progress:'',issues:'',decisions:'',next:opened.active?.text??'',team:'Solo',hours:'12',mode:'Hackathon'});
 const [manual,select]=useState(null),[result,report]=useState('Unverified');
 const paths=manual??suggest(files,fields.next);
 useEffect(()=>{
  if(!key)return;
  fingerprint(files).then(identify).catch(()=>say('Source comparison unavailable.'));
  snapshots(key).then(show).catch(()=>say('Device history unavailable. Use a backup instead.'));
  if(kit)readChecks(kit,files,files.get('verification.json')).then(report).catch(()=>say('Invalid local report. Run verify.py in a trusted checkout.'));
 },[]);
 function restore(item){
  const {key:source,version,time,fingerprint,verification,...saved}=checkpoint.parse(item);
  if(source!==key)throw Error();
  set(saved);select(null);
  say(fingerprint!==hash?'Source changed. Previous evidence is stale. Review before continuing.':'Restored notes. Previous checks · '+verification);
 }
 async function load(input,checks){
  if(!input)return;
  try{
   if(input.size>64000)throw Error();
   if(checks)report(await readChecks(kit,files,new Uint8Array(await input.arrayBuffer())));
   else restore(JSON.parse(await input.text()));
  }catch{if(checks)report('Unverified');say('Invalid or incompatible file.')}
 }
 async function save(action){
  try{
   const item=checkpoint.parse({...fields,name:fields.name.trim(),key,fingerprint:hash,time:Date.now(),version:1,verification:result});
   if(action==='backup'){
    const a=document.createElement('a');
    a.download='checkpoint.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(item)],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);return;
   }
   if(action==='docs')return downloadArchive(archiveProject(documentation(item,kit,files)),'project-docs.zip');
   show(await snapshots(key,old=>[item,...old].slice(0,20)));say('Checkpoint saved on this device.');
  }catch{say('Check the project name, note length and local storage.')}
 }
 if(!key)return null;
 return <details className="kit-notes"><summary>Progress, verification and presentation</summary>
  <p>Save up to 20 checkpoints per starter on this device. Only notes, check status and a source fingerprint are stored. Leave out secrets.</p>
  {kit&&<><label>Load verification.json<input type="file" accept=".json" onChange={e=>load(e.target.files[0],true)}/></label>
    <p>Local checks · {result}. A report is self-reported and covers only the listed build or tests. Verify the demo separately.</p></>}
  {Object.entries({name:'Checkpoint name',progress:'Completed steps',issues:'Known issues',decisions:'Design decisions',next:'Next milestone',team:'Team assignments'}).map(([id,label])=>
    <label key={id} style={{display:'block'}}>{label}<textarea style={{width:'100%'}} rows={2} maxLength={id==='name'?80:800} value={fields[id]} onChange={e=>{set({...fields,[id]:e.target.value});if(id==='next')select(null)}}/></label>)}
  {Object.entries({mode:['Hackathon','Academic','Portfolio'],hours:['6','12','24','48']}).map(([id,choices])=><label key={id}>{id==='mode'?'Delivery mode':'Hours available'}
   <select value={fields[id]} onChange={e=>set({...fields,[id]:e.target.value})}>{choices.map(x=><option key={x}>{x}</option>)}</select></label>)}
  <p>Allow {Math.ceil(fields.hours/4)} hours for testing and rehearsal. Start with one runnable workflow.</p>
  {!kit&&fields.next.trim()&&<Sources files={files} paths={paths} select={select} context={'Review PROJECT.md. Implement only this milestone and verify it.\n'+fields.next}/>}
  <fieldset disabled={!hash}>
   {['Save checkpoint','Download backup','Download project docs'].map((label,i)=><button key={label} className="secondary" type="button" onClick={()=>save(['save','backup','docs'][i])}>{label}</button>)}
   <label>Restore checkpoint.json<input type="file" accept=".json" onChange={e=>load(e.target.files[0],false)}/></label>
   {history.map(item=><p key={item.time}>{item.name} · {new Date(item.time).toLocaleString()} · {hash===item.fingerprint?item.verification:'Stale'}
    <button type="button" onClick={()=>restore(item)}>Restore</button>
    <button type="button" onClick={()=>snapshots(key,old=>old.filter(x=>x.time!==item.time)).then(show).catch(()=>say('Unable to delete checkpoint.'))}>Delete</button></p>)}
  </fieldset>
  <p role="status">{message}</p>
 </details>
}
