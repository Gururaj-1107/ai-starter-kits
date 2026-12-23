import React,{useState,useEffect,useRef} from 'react';
import {downloadArchive} from './archive.mjs';
import {checklist,outcomes,reviewReport,stalePath} from './recovery.mjs';
import {identity} from './task-review.mjs';
import './recovery.css';

export function useRecoveryWorker(){
 const active=useRef(null);
 useEffect(()=>()=>active.current?.terminate(),[]);
 return data=>new Promise((resolve,reject)=>{
  active.current?.terminate();
  const worker=new Worker(new URL('./recovery.worker.mjs',import.meta.url),{type:'module'});
  active.current=worker;
  worker.onerror=()=>{worker.terminate();reject(Error('Analysis unavailable. Reopen the project and retry.'))};
  worker.onmessage=({data})=>{
   worker.terminate();
   if(data.error)reject(Error(data.error));else resolve(data);
  };
  worker.postMessage(data);
 });
}

export function RecoveryDesk({opened,current,rows,previous,reference,links,checks,setChecks,choices,choose,evidence,issues,repair}){
 const [message,say]=useState(''),[busy,setBusy]=useState(false);
 const run=useRecoveryWorker();
 const expected=reference?.hashes??opened.standalone?.hashes??opened.baseline?.hashes;
 const old=previous??(!reference?opened.baseline?.files:null);
 rows=rows.filter(r=>!stalePath(r.path));
 const missing=rows.filter(r=>r.level==='High'&&!choices.has(r.path));
 const undo=rows.filter(r=>['Restore','Remove'].includes(choices.get(r.path)));
 const ready=!!(old&&current&&expected&&(reference?.version!==1||reference?.fingerprint));
 const input={key:identity(opened),root:opened.root??'',now:current,expected,rows,choices,checks,evidence,issues};
 const [confirm,setConfirm]=useState(false);
 useEffect(()=>{setConfirm(false);say('')},[choices,old]);
 async function exportCopy(){
  setBusy(true);say('');
  try{
   const {bytes}=await run({...input,files:opened.allFiles??opened.files,starter:!!(!reference&&opened.baseline),previous:old,paths:reference?.paths,links});
   downloadArchive(bytes,'recovered-project.zip');
   say('Recovered copy prepared. Test it in a new directory and import fresh results.');
  }catch(e){say(e.message)}finally{setBusy(false)}
 }
 async function report(){
  try{
   const result=await reviewReport({...input,next:action});
   downloadArchive(new TextEncoder().encode(JSON.stringify(result,null,2)),'development-report.json','application/json');
   say('Development report prepared.');
  }catch{say('Unable to create report. Reopen your project.')}
 }
 const failed=checklist.filter(k=>checks[k]==='Failed');
 const action=failed.length||evidence==='Failed'?'Repair the failed check before starting another feature.':
  ['Invalid','Stale'].includes(evidence)?'Run fresh checks on this copy.':
  missing.length&&!ready?'Inspect high-priority edits in Changes and load a matching earlier copy to restore files.':
  missing.length?'Inspect high-priority changes before accepting edits.':
  undo.length?'Review the recovery summary and test a new copy.':
  evidence!=='Passed'?'Verify the project in a trusted local environment.':
  checklist.some(k=>checks[k]!=='Passed')?'Confirm the remaining checklist items.':'Continue with a single reviewed task.';
 return <>
 <section className="health-guide recovery-summary">
  <small>Recommended next action</small><h3>{action}</h3>
  <p>{opened.standalone?.kit.name??opened.project?.configuration??opened.title} · {evidence}</p>
  <p>Changes · {rows.length} / High priority awaiting review · {missing.length} / Selected for recovery · {undo.length}</p>
  {opened.demo&&<p>Practice project · Keep the weekly dashboard title, restore owner-only access in src/auth.js, then check the recovery preview. The example stays in your browser.</p>}
  <button type="button" className="secondary" onClick={()=>repair(failed[0]||'')}>Prepare focused repair</button>
 </section>
 <details id="studio-recovery" className="health-guide recovery-desk" open={opened.demo||undefined}>
  <summary>Recovery · {undo.length} {undo.length===1?'file':'files'} selected</summary>
  {!ready?<p>Open Changes and load a matching earlier ZIP for your task or starter. A hash cannot recover the original file. Legacy task baselines support comparison only.</p>:<>
   <p>{reference?'Using your matched earlier source.':'Using the original starter. This may undo your own customizations. Load a task reference in Changes for a more recent copy.'} Keep your original folder and database backup.</p>
   <p>Unselected files stay as they are. High priority changes need an explicit choice. Restore replaces an entire file. Remove excludes a new file from the copy.</p>
   <fieldset disabled={busy}>
    <legend>Choose changes</legend>
    {rows.map(r=><label key={r.path}><span>{r.level} · {r.kind} · {r.path}{r.outside?' · Outside task':''}<small style={{display:'block'}}>{r.check}</small></span>
     <select aria-label={'Decision for '+r.path} value={choices.get(r.path)??''} onChange={e=>{
      const next=new Map(choices);if(e.target.value)next.set(r.path,e.target.value);else next.delete(r.path);choose(next);
     }}>
      <option value="">{r.level==='High'?'Review required':'Keep by default'}</option>
      <option>Keep</option><option>{r.kind==='Added'?'Remove':'Restore'}</option>
     </select></label>)}
   </fieldset>
   <h4>Preview recovered project</h4>
   <p>Keep · {rows.length-undo.length-missing.length} / Awaiting review · {missing.length}</p>
   <ul>{undo.map(r=><li key={r.path}>{choices.get(r.path)} {r.path} · {r.check}</li>)}</ul>
   {opened.root&&<p>Only {opened.root} will be edited. The download includes the remaining non-private project folders.</p>}
   <p>Previous verification and task baselines are excluded. Review dependency pairs and migration order. Recreate private settings and test against disposable data.</p>
   <label><input type="checkbox" checked={confirm} disabled={busy||!!missing.length||!undo.length} onChange={e=>setConfirm(e.target.checked)}/> I reviewed these whole-file changes.</label>
   <button className="primary" disabled={busy||!!missing.length||!undo.length||!confirm} onClick={exportCopy}>Download recovered ZIP</button>
  </>}
 </details>
 <details id="studio-verification" className="health-guide recovery-desk">
  <summary>Completion checklist · {checklist.filter(k=>checks[k]==='Passed').length} of {checklist.length} self-reported</summary>
  <p>{opened.external?'User-reported result':'Local verifier'} · {evidence}. Your checklist is separate from verification evidence. Reopening a project resets these reminders.</p>
  {checklist.map(k=><label key={k}><span>{k}</span><select value={checks[k]??'Pending'} onChange={e=>setChecks({...checks,[k]:e.target.value})}>
    {outcomes.map(o=><option key={o}>{o}</option>)}
  </select></label>)}
  <p>Download file decisions, checks and remaining issues as JSON. No source is included.</p>
  <button className="secondary" disabled={!current||busy} onClick={report}>Download development report</button>
 </details>
 {message&&<p role="status">{message}</p>}
 </>
}
