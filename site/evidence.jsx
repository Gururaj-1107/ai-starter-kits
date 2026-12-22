import React,{useEffect,useRef,useState} from 'react';
import {assess,nextAction} from './project-evidence.mjs';

export function useEvidence(opened){
 const ticket=useRef(0);
 const [value,set]=useState({});
 async function load(input){
  const id=++ticket.current;
  set({opened,status:'Unverified',busy:true});
  let result;
  try{
   const bytes=input instanceof File?(input.size>131072?null:new Uint8Array(await input.arrayBuffer())):input;
   result=bytes===null?{status:'Invalid',report:null}:await assess(opened,bytes);
  }catch{result={status:'Invalid',report:null}}
  if(id===ticket.current)set({opened,...result});
 }
 useEffect(()=>{
  if(opened)load(opened.files.get('verification.json'));
  return ()=>{ticket.current++};
 },[opened]);
 return {...(value.opened===opened?value:{status:'Unverified'}),load};
}

export function HealthSummary({opened,state}){
 const changes=opened.standalone?.changes??opened.changes??[];
 const deps=changes.filter(c=>/(?:package(?:-lock)?\.json|requirements\.txt|pom\.xml|go\.(?:mod|sum))$/.test(c.path));
 const db=changes.filter(c=>/migration|schema|\.sql$/i.test(c.path));
 const fileNames=rows=>rows.map(c=>c.path).join(', ')||'No tracked changes';
 return <section id="studio-overview" className="health-guide" aria-label="Project status">
  <h3>{state.busy?'Checking report…':'Local checks · '+state.status}</h3>
  <p>{nextAction(state.status)}</p>
  <details><summary>Review setup and changes · {changes.length} files</summary>
    <p>Setup · {opened.standalone?.kit.runtime??opened.project?.configuration}. Follow the original README.md instructions.</p>
    <p>Dependencies · {fileNames(deps)}</p>
    <p>Database · {fileNames(db)} {db.length>0&&'Back up data and review migrations in a disposable copy.'}</p>
    {state.version&&<p>{state.version===3?'Source, tests and supported configuration files were compared. Notes, build outputs and private files are excluded.':'Earlier verifier checks original starter files. New files may remain stale.'}</p>}
    {state.different?.length>0&&<p>Recheck changed coverage · {state.different.slice(0,10).join(', ')}</p>}
    {state.checks?.map(c=><p key={c.name}>{c.name} · {c.passed===null?'Pending':c.passed?'Passed':'Failed'}</p>)}
    <p>Next task · {opened.active?.text??'Review the outstanding work in TASKS.md or choose one change.'}</p>
    <p>These are unsigned local results. Sample workflows and database integration require separate checks.</p>
  </details>
 </section>
}
