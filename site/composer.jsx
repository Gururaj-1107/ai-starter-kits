import React,{useState,useEffect} from 'react';
import {suggest,changes} from './compose-options.mjs';

export default function Composer({project,actions,canPrefillTask}){
  const {template,configuration:current}=project.resolved;
  const [next,preview]=useState(null),[prior,undo]=useState(null),[diff,set]=useState(null);
  const {prepareProject,select,prefillTask}=actions;
  const options=template.configurations;
  const active=current.features||[];
  const label=ref=>project.features.find(f=>f.id===ref.split('@')[0])?.label||ref;
  const available=project.features.filter(f=>options.some(c=>c.features?.includes(f.id+'@'+f.version)));
  const last=React.useRef(current);
  useEffect(()=>{
    if(last.current.id!==current.id)undo(last.current);
    last.current=current;
    preview(null);
  },[current.id]);
  useEffect(()=>{
    if(!next)return;
    let alive=true;
    set(null);
    Promise.all([current,next].map(c=>prepareProject(c.id,[]))).then(([a,b])=>{
      if(alive)set(changes(a,b));
    }).catch(()=>{if(alive)set(false)});
    return ()=>{alive=false};
  },[current.id,next,prepareProject]);
  const removed=active.filter(ref=>!next?.features?.includes(ref));
  function task(f){
    prefillTask({text:'Add '+f.label+' to '+template.name+' while preserving '+current.id+'.',
      checks:['Cover the new workflow and invalid input with tests.','Existing project verification still passes.']});
  }
  return <section className="composer" aria-label="Feature composer">
    <h4>{available.length?'Compose features':'Extend this starter'}</h4>
    {!!available.length&&<p>Preview a tested combination before switching. You can also queue an untested idea as a task.</p>}
    <div className="feature-grid">{available.map(f=>{
      const ref=f.id+'@'+f.version;
      const match=suggest(options,current,ref);
      const replacing=match&&(match.modules.length||match.removed.some(x=>x!==ref)||match.added.some(x=>x!==ref));
      return <div key={f.id}>
        <button type="button" aria-pressed={active.includes(ref)} disabled={!match||project.busy}
          onClick={()=>preview(match.c)}>{active.includes(ref)?'✓ ': '+ '}{f.label}</button>
        <small>Needs {f.requires.join(', ')||'core only'}{f.conflicts.length?' · Excludes '+f.conflicts.join(', '):''}</small>
        {!match?<small>Required in all presets</small>:replacing?<><small>No exact preset. Closest match changes {[
          ...match.modules,...match.removed.filter(x=>x!==ref).map(label),...match.added.filter(x=>x!==ref).map(label)].join(', ')}.</small>
          {!active.includes(ref)&&<button disabled={!canPrefillTask} onClick={()=>task(f)}>Keep setup and draft task</button>}</>:null}
      </div>;
    })}</div>
    <details><summary>Other feature ideas</summary><p>These modules have no tested preset for this starter. Add one as a reviewed development task.</p>
      {project.features.filter(f=>!available.includes(f)).map(f=><button key={f.id} disabled={!canPrefillTask} onClick={()=>task(f)}>Draft task · {f.label}</button>)}
    </details>
    {prior&&prior.id!==current.id&&<button type="button" disabled={project.busy} onClick={()=>preview(prior)}>Undo configuration change</button>}
    {next&&<div aria-live="polite">
      <h4>Preview · {next.id}</h4>
      {!!removed.length&&<p className="drop-note">Removes {removed.map(label).join(', ')} from the next ZIP.</p>}
      {Object.entries(next.modules).filter(([k,m])=>m!==current.modules[k]).map(([k,m])=><p key={k}>{k} → {m}</p>)}
      {diff===null?'Comparing generated projects…':diff===false?'Could not compare. Close and retry.':<>
        <p>{diff.length} changes to the base project. Review your tasks again after switching.</p>
        <ul>{diff.map(([kind,status,path])=><li key={path}>{kind} · {status} <code>{path}</code></li>)}</ul>
        {!diff.some(([kind])=>kind==='Dependency')&&<p>No dependency changes.</p>}
        <button className="primary" type="button" disabled={project.busy} onClick={()=>{select(next.id);preview(null)}}>{removed.length?'Confirm replacement':'Apply combination'}</button>
      </>}
      <button type="button" onClick={()=>preview(null)}>Cancel preview</button>
    </div>}
  </section>;
}
