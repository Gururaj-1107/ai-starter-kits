import {projectHealth} from './health.mjs';
import {downloadArchive as saveHealth} from './archive.mjs';
import {recommendFiles} from './ranking.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {remember,verifyEvidence} from './workspace-review.mjs';

export function History({configuration}){
  const [items,setItems]=useState([]);
  const [error,fail]=useState(false);
  function load(value){remember(value).then(setItems).catch(()=>fail(true));}
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{if(enabled)load();},[enabled]);
  return <details className="repair-tools" onToggle={e=>setEnabled(e.currentTarget.open)}>
    <summary>Recent projects on this device</summary>
    <p>Only starter configuration names you save here are remembered. Reopen the ZIP or folder to resume.</p>
    {error?<p>Local storage unavailable.</p>:<>
      {configuration&&<button className="secondary" onClick={()=>load(configuration)}>Remember this configuration</button>}
      <ul>{items.map(id=><li key={id}>{id}</li>)}</ul>
      {items.length>0&&<button onClick={()=>load(null)}>Forget recent projects</button>}
    </>}
  </details>;
}

export function Evidence({opened,evidence,task}){
  const [report,setReport]=useState();
  const health=projectHealth(opened,report);
  return <details className="repair-tools" id="local-checks">
    <summary>Verification and project health</summary>
    <p>Setup steps marked complete: {opened.checklist?.setup?.filter(s=>s.completed).length??0} of {opened.checklist?.setup?.length??0}. Configuration: {opened.project?.configuration??'unknown'}.</p>
    <p>{opened.baseline?'Recognized baseline':'Unverified origin'} / {opened.changes.length} file changes. Run npm run verify only in trusted projects that include the script. Import verification.json here.</p>
    <label>Verification report<input type="file" accept=".json" onChange={async event=>{
      const f=event.target.files?.[0];if(!f)return;
      event.target.value='';
      try{
        if(f.size>131072)throw Error();
        setReport(await verifyEvidence(opened,await f.text()));
      }catch{setReport(null);}
    }}/></label>
    {report===null?<p role="alert">Invalid or mismatched report.</p>:report?<div role="status">
      <p>Locally reported at {report.time} / {report.stale?'Stale or incomplete fingerprints':'Tracked files match'}</p>
      {Object.entries(report.checks).map(([key,value])=><p key={key}>{key}: {value}</p>)}
    </div>:<p>No local evidence imported.</p>}
    <section><h4>{health.status}</h4>
      <p>{health.upgradeChanges} available file changes / {health.conflicts.length} conflicts / {health.pending.length} pending tasks</p>
      {health.next&&<p>Next unblocked task / {health.next}</p>}
      {report&&<button type="button" onClick={()=>saveHealth(JSON.stringify({schemaVersion:1,configuration:opened.project.configuration,
        status:report.stale?'stale':Object.values(report.checks).every(s=>s==='pass')?'reported pass':'review needed',
        time:report.time,checks:report.checks,source:'Unsigned local verification.json'},null,2),'VERIFICATION_REPORT.json','application/json')}>Download verification summary</button>}
      <p>Missing environment declarations / {health.missing.join(', ')||'None detected'}</p>
      <p>Changed package or migration files / {[...health.dependencies,...health.migrations].join(', ')||'None detected'}</p>
      {health.revision&&<p>Recognized catalog revision {health.revision}</p>}
      <ul>{[...health.packages,...health.problems].map((p,i)=><li key={i}>{p}</li>)}</ul>
      <details><summary>Review repair prompt</summary><pre>{health.repair}</pre></details>
      <button onClick={()=>saveHealth(JSON.stringify(health,null,2),'project-health.json','application/json')}>Export health report</button>
    </section>
    <p>Current task: {task||'None selected'}. Related tests: {evidence.join(', ')||'No mapping'}. Suite results do not prove individual acceptance checks. Record those manually.</p>
  </details>;
}

export function Intelligence({opened,task,context,budget,setSelected,onAnalysis}){
  const worker=useRef();
  const cache=useRef(null);
  const [mode,setMode]=useState('Balanced');
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState();
  const stop=()=>{worker.current?.terminate();worker.current=null;setBusy(false);};
  useEffect(()=>{
    setResult(null);
    setBusy(false);
    return ()=>{worker.current?.terminate();worker.current=null;};
  },[task,context?.id,budget,mode,opened.files]);
  async function start(file){
    stop();setBusy(true);setResult(null);
    try{
      if(!file&&cache.current?.files===opened.files){
        const graph=cache.current.graph;
        if(cache.current?.files===opened.files){
          const matched=recommendFiles(graph,task,context,mode,budget);
          setResult({...graph,...matched});onAnalysis(graph.full);setBusy(false);
        }
        return;
      }
      if(file?.size>16*1024*1024)throw Error();
      const w=new Worker(new URL('./intelligence.worker.mjs',import.meta.url),{type:'module'});
      worker.current=w;
      w.onerror=()=>{stop();setResult({error:'Analysis unavailable. Choose context manually.'});};
      w.onmessage=({data})=>{
        if(worker.current!==w)return;
        stop();setResult(data);
        if(data.ranked){
          cache.current={files:opened.files,graph:data.graph};
          onAnalysis(data.full);
        }
      };
      const snapshot=await file?.arrayBuffer();
      if(worker.current===w)w.postMessage({files:opened.files,changes:opened.changes.map(c=>c.path),task,context,mode,budget,snapshot});
    }catch{stop();setResult({error:'Unable to analyze this project or snapshot.'});}
  }
  return <div className="intelligence">
    <h5>Choose context for this task</h5>
    <p>Inspect relative imports, routes and changed dependencies on this device. Only eligible source files up to 64 KiB are analyzed.</p>
    <label>Context mode<select value={mode} onChange={e=>setMode(e.target.value)}>
      {['Minimal','Balanced','Extended','Custom'].map(m=><option key={m}>{m}</option>)}
    </select></label>
    {busy?<button type="button" onClick={stop}>Cancel analysis</button>:
      <button type="button" className="secondary" onClick={()=>start()}>Analyze project</button>}
    <label>Compare with second ZIP<input type="file" accept=".zip" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];if(file)start(file);e.target.value='';
    }}/></label>
    {result?.error&&<p role="alert">{result.error}</p>}
    {result?.rows&&<p role="status">Changes in second ZIP: {result.rows.join(', ')||'None'}</p>}
    {result?.ranked&&<>
      <p role="status">{result.ranked.length} eligible files / {result.full.toLocaleString()} estimated source tokens. Configuration: {result.packages.join(', ')||'unknown'}.</p>
      {result.warnings.map(w=><p key={w}>{w}</p>)}
      {mode!=='Custom'&&<><p>Suggested excerpts: {result.selected.map(s=>s.path).join(', ')||'No relevant files'}. Review before sharing.</p>
        <button type="button" disabled={!result.selected.length} onClick={()=>setSelected(result.selected)}>Use suggested excerpts</button></>}
      {result.ranked.some(r=>r.skip==='budget')&&<p role="alert">Relevant files exceed the estimated budget. Review excluded files.</p>}
      <details><summary>Dependencies and selection reasons</summary>
        {result.ranked.map(r=><article key={r.path}>
          <strong>{r.path}</strong> / {r.kind} / {r.tokens} tokens {r.partial?'(first 1,600 characters)':''}
          <p>{r.reasons.join(', ')} / {r.skip||'suggested'}</p>
          {!!r.symbols?.length&&<p>Available functions / {r.symbols.map(s=>s.name).join(', ')}</p>}
          {!!r.edges.length&&<p>Imports {r.edges.join(', ')}</p>}
          {!!r.routes.length&&<p>{r.routes.join(', ')}</p>}
        </article>)}
      </details>
    </>}
  </div>;
}
