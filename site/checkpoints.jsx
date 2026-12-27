import {SessionDesk} from './session-desk.jsx';
import Insights from './usage.jsx';
import {routeHref} from './routes.mjs';
import {storageKey,identity} from './task-review.mjs';
import {historyKeys} from './checkpoints.mjs';
import React,{useState,useEffect} from 'react';
import {fingerprint,snapshots,checkpoint,documentation} from './checkpoints.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {Sources} from './portable-review.jsx';
import {suggest} from './portable.mjs';

const Focused=React.lazy(()=>import('./focused.jsx'));
export function Checkpoints({draft,draftRef,graph,previous,opened,verification,current,onRestore,changes=[]}){
 const {files,standalone,project}=opened,kit=standalone?.kit;
 const [preferences,configure]=useState({agent:opened.workspace?.agent??'Generic',limit:opened.workspace?.limit??4000});
 const [prepared,prepare]=useState(null);
 const [session,setSession]=useState(opened.projectId);
 const key=storageKey({...opened,projectId:session}), prefix=key.slice(0,-session.length);
 const [other,list]=useState([]);
 const [history,show]=useState([]),[hash,identify]=useState(''),[message,say]=useState('');
 const [fields,set]=useState(opened.workspace?.notes??{name:kit?.name??identity(opened),progress:'',issues:'',decisions:'',next:opened.active?.text??'',team:'Solo',hours:'12',mode:'Hackathon'});
 const [manual,select]=useState(null);
 const result=verification.status;
 const paths=manual??suggest(files,fields.next);
 useEffect(()=>{
  if(!key)return;
  fingerprint(files).then(identify).catch(()=>say('Source comparison unavailable.'));
  historyKeys(prefix).then(async keys=>{
    const sets=await Promise.all(keys.filter(k=>k!==key).map(k=>snapshots(k)));
    list(sets.flat().sort((a,b)=>b.time-a.time));
  }).catch(()=>say('Older histories unavailable.'));
  snapshots(key).then(show).catch(()=>say('Device history unavailable. Use a backup instead.'));
 },[key]);
 function restore(item){
  const {key:source,version,time,hashes,fingerprint,verification,...saved}=checkpoint.parse(item);
  if(source!==identity(opened)&&!source.startsWith(prefix))throw Error();
  setSession(/^[a-f0-9-]{36}$/i.test(source.split('|').at(-1))?source.split('|').at(-1):opened.projectId);set(saved);select(null);onRestore(item);
  say(fingerprint!==hash?'Source changed. Previous evidence is stale. Review before continuing.':'Restored notes. Previous checks · '+verification);
 }
 async function load(input,checks){
  if(!input)return;
  try{
   if(checks)return verification.load(input);
   if(input.size>1048576)throw Error();
   restore(JSON.parse(await input.text()));
  }catch{say('Invalid or incompatible file.')}
 }
 async function save(action){
  try{
   const item=checkpoint.parse({...fields,hashes:current,name:fields.name.trim(),key,fingerprint:hash,time:Date.now(),version:1,verification:result});
   if(action==='backup'){
    const a=document.createElement('a');
    a.download='checkpoint.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(item)],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);return;
   }
   if(action==='memory'){
    const {memory}=await import('./focused.mjs');
    try{return downloadArchive(archiveProject(memory(item,files)),'continuation-notes.zip')}catch(e){say(e.message);return}
   }
   if(action==='docs')return downloadArchive(archiveProject(documentation(item,kit,files)),'project-docs.zip');
   show(await snapshots(key,old=>[item,...old].slice(0,20)));say('Checkpoint saved on this device.');
  }catch{say('Check the project name, note length and local storage.')}
 }
 if(!key)return null;
 return <>
 {(kit||project?.template)&&<p>Stuck on setup? <a href={routeHref('starter',kit?{id:kit.id}:{id:project.template,preset:project.configuration},'discussions')} target="_blank" rel="noopener noreferrer">Open starter discussions in a new tab</a>. Your files stay here.</p>}
 <SessionDesk {...{draft,draftRef,graph,previous,opened,session,fields,current,changes,preferences}} prepare={task=>{
  prepare({...task,key:crypto.randomUUID()});
  const panel=document.getElementById('studio-focused');panel.open=true;panel.scrollIntoView({block:'start'});
 }}/>
 <section className="insights"><h3>Development timeline</h3>
 <p>Review changes → prepare a task → run checks locally → record usage → save a checkpoint.</p>
 <details><summary>{changes.length} file changes · {result}</summary>{changes.map(c=><p key={c.path}>{c.kind} · {c.path}</p>)}</details>
 {[...history,...other].sort((a,b)=>b.time-a.time).slice(0,8).map(item=><article key={item.key+item.time}>
 <strong>{item.name}</strong> · {new Date(item.time).toLocaleString()} · {item.fingerprint===hash?item.verification:'Recheck changes'}
 <p>{item.progress}</p>{item.issues&&<p>Outstanding · {item.issues}</p>}{item.decisions&&<p>Decision · {item.decisions}</p>}
 <p>Next · {item.next||'Choose a task'}</p>
 <button type="button" onClick={()=>restore(item)}>Resume notes and usage · {item.key.slice(-6)}</button></article>)}
 <p>Save a checkpoint below to reconnect usage when reopening this ZIP.</p></section>
 <Insights key={session} project={session}/>
 <details id="studio-focused" className="kit-notes health-guide"><summary>Build task-specific AI context</summary><React.Suspense fallback="Preparing files…"><Focused key={prepared?.key} {...{prepared,preferences,configure}} current={current} opened={opened} changes={changes} files={files} initial={fields.next}/></React.Suspense></details>
 <details id="studio-memory"  className="kit-notes health-guide"><summary>Progress, verification and presentation</summary>
  <p>Save up to 20 checkpoints per project on this device. Only notes, check status, file names and fingerprints are stored. Leave out secrets.</p>
  {kit&&<><label>Load verification.json<input type="file" accept=".json" onChange={e=>{load(e.target.files[0],true);e.target.value=""}}/></label>
    <p>A report is self-reported and covers only the listed build or tests. Verify the demo separately.</p></>}
  {Object.entries({name:'Checkpoint name',progress:'Completed steps',issues:'Known issues',decisions:'Design decisions',next:'Next milestone',team:'Team assignments'}).map(([id,label])=>
    <label key={id} style={{display:'block'}}>{label}<textarea style={{width:'100%'}} rows={2} maxLength={id==='name'?80:800} value={fields[id]} onChange={e=>{set({...fields,[id]:e.target.value});if(id==='next')select(null)}}/></label>)}
  {Object.entries({mode:['Hackathon','Academic','Portfolio'],hours:['6','12','24','48']}).map(([id,choices])=><label key={id}>{id==='mode'?'Delivery mode':'Hours available'}
   <select value={fields[id]} onChange={e=>set({...fields,[id]:e.target.value})}>{choices.map(x=><option key={x}>{x}</option>)}</select></label>)}
  <p>Allow {Math.ceil(fields.hours/4)} hours for testing and rehearsal. Start with one runnable workflow.</p>
  {!kit&&fields.next.trim()&&<Sources files={files} paths={paths} select={select} context={'Review PROJECT.md. Implement only this milestone and verify it.\n'+fields.next}/>}
  <p>Download a separate copy of your continuation notes. Review it before merging anything into your project.</p>
  <fieldset disabled={!hash||!current||verification.busy}>
   <button type="button" className="secondary" onClick={()=>save('memory')}>Download continuation notes</button>
   {['Save checkpoint','Download backup','Download project docs'].map((label,i)=><button key={label} className="secondary" type="button" onClick={()=>save(['save','backup','docs'][i])}>{label}</button>)}
   <label>Restore checkpoint.json<input type="file" accept=".json" onChange={e=>load(e.target.files[0],false)}/></label>
   {!!other.length&&<details><summary>Resume a different copy or legacy project</summary>
   <p>Choose notes to restore into this session. The selected local history and usage will reopen.</p>
   {other.map(item=><p key={item.key+item.time}><button type="button" onClick={()=>restore(item)}>Use {item.name} · {new Date(item.time).toLocaleString()} · {item.key.slice(-6)}</button>
    <button type="button" onClick={()=>snapshots(item.key,rows=>rows.filter(x=>x.time!==item.time)).then(()=>list(other.filter(x=>x!==item))).catch(()=>say('Unable to delete checkpoint.'))}>Delete saved copy</button></p>)}
   </details>}
   {history.map(item=><p key={item.time}>{item.name} · {new Date(item.time).toLocaleString()} · {hash===item.fingerprint?item.verification:'Stale'}
    <button type="button" onClick={()=>restore(item)}>Restore</button>
    <button type="button" onClick={()=>snapshots(key,old=>old.filter(x=>x.time!==item.time)).then(show).catch(()=>say('Unable to delete checkpoint.'))}>Delete</button></p>)}
  </fieldset>
  <p role="status">{message}</p>
 </details></>
}
