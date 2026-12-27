import FirstRun from './first-run.jsx';
import './journey.css';
import Combine from './team-merge.jsx';
import {roots,scope} from './impact.mjs';
import {WorkPlanner} from './work-planner.jsx';
import {useEvidence,HealthSummary} from './evidence.jsx';

import {ContinueKit} from './portable-review.jsx';
import {inspectKit} from './portable.mjs';
import FeatureUpgrade from './feature-upgrade.jsx';
import {demoOld,demoNew} from './recovery.mjs';
import {directoryFiles,localWorkspace,workspace,resume} from './workspace18.mjs';
import {usageStore,mergeRuns,key as runKey} from './usage-history.mjs';
import {snapshot,compare,identity} from './task-review.mjs';
import LogReview from './log-review.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { siteHref,routeHref } from './routes.mjs';
import { inspectArchive, inspectFolder, privateProjectPath } from './project-import.mjs';
import { applyUpgrade, compareUpgrade, describeBaseline, readProjectManifest, reviewProject, stampProject } from './project-version.mjs';
import { historicalBaseline } from './pilot-baselines.mjs';
import { archiveProject, downloadArchive } from './archive.mjs';
import { ResumeEditor } from './resume-editor.jsx';
import { History } from './continue.jsx';
import { Diagnostics } from './diagnostics.jsx';
import { catalogBaseline, changePreview } from './resume-review.mjs';
import { projectPlanPath, readProjectPlan } from './project-plan.mjs';
import { RecoveredChecklist } from './setup-checklist.jsx';
import { deliveryPath, deliveryStatus, readDelivery } from './delivery-plan.mjs';

function snippet(contents) {
  if (contents === undefined) return 'File removed or absent.';
  try {
    const text = typeof contents === 'string' ? contents : new TextDecoder('utf-8', { fatal: true }).decode(contents);
    return text.slice(0, 3000) + (text.length > 3000 ? '\n…' : '');
  } catch { return 'Binary file. No text preview.'; }
}

function ChangedLines({ before, after }) {
  const [expanded, setExpanded] = useState(false);
  const diff = expanded ? changePreview(before, after) : null;
  return <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary>Preview changed lines</summary>
    {expanded && (diff ? <pre>{diff}</pre> : <p>A bounded text comparison is unavailable for this file.</p>)}
  </details>;
}

export default function OpenProject({ catalog,onPlan,prepareProject, configurationIds, makeHandoff, taskAreas, onClose }) {
  const [folderPicker] = useState(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    return input.webkitdirectory === true;
  });
  const [root,setRoot]=useState('');
  const [opened, setOpened] = useState(null);
  const verification=useEvidence(opened);
  const externalFiles=React.useMemo(()=>opened&&!opened.known&&!opened.standalone?scope(opened.files,root):null,[opened,root]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [choices, setChoices] = useState(new Map());
  const [task, setTask] = useState('');
  const [checks, setChecks] = useState('');
  const [session, setSession] = useState(0);
  const [pendingChoice, setPendingChoice] = useState('');
  const request = useRef(0);
  const heading = useRef(null);
  const draft=useRef(null),[pending,stage]=useState(null),[directory,connect]=useState(null);
  const [recent,list]=useState([]),[selected,pick]=useState(null);
  useEffect(()=>{
    const load=()=>localWorkspace().then(list).catch(()=>{});
    load();window.addEventListener('studio-saved',load);
    return ()=>window.removeEventListener('studio-saved',load);
  },[]);
  async function folder(){
    try{
      const handle=directory??await window.showDirectoryPicker({mode:'read'});
      await open(await directoryFiles(handle),true,!!opened,handle);
    }catch(e){if(e.name!=='AbortError')setError('Folder unavailable. Reselect the project folder or ZIP.')}
  }
  async function apply(next,id,meta,handle){
   if(id!==request.current)return;
   const restoreRoot=meta?.root??'';
   if(meta?.runs.length){
    await usageStore(old=>{
     const saved=new Map(old.map(r=>[runKey(r),r]));
     for(const r of meta.runs)if(saved.has(runKey(r))&&JSON.stringify(saved.get(runKey(r)))!==JSON.stringify(r))throw Error('Conflicting session IDs. Review usage before importing.');
     return mergeRuns(old,meta.runs.filter(r=>!saved.has(runKey(r))));
    });
   }
   if(id!==request.current)return;
   const {active,delivery,checklist}=next;
   setChoices(new Map());setPendingChoice(checklist?.next??'');
   setTask(delivery?active?.text??'':checklist?.next??'');
   setChecks(delivery?active?.checks.join('\n')??'':checklist?.checkedTask===checklist?.next?checklist?.checks.join('\n')??'':'');
   draft.current=null;setRoot(restoreRoot);setSession(id);setOpened({...next,workspace:meta});
   connect(handle??null);stage(null);pick(null);setError(next.warning??'');
  }
  async function preview(next,id,refresh,handle){
   const saved=refresh?draft.current:selected;
   if(!saved&&!refresh)return apply(next,id,null,handle);
   if(!saved||identity(next)!==saved.key||saved.root&&!roots(next.files).includes(saved.root))throw Error('Choose the matching starter and application folder. Your current project is unchanged.');
   const hashes=await snapshot(scope(next.files,saved.root));
   const delta=compare(saved.hashes,hashes);
   if(id===request.current)stage({next,id,delta,saved,hashes,handle,refresh});
  }
  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(()=>{
    if(opened?.demo){
      const section=document.getElementById('studio-recovery');
      section?.querySelector('summary')?.focus({preventScroll:true});
      section?.scrollIntoView({block:'center'});
    }
  },[opened]);

  async function demo(){
    stage(null);pick(null);connect(null);
    const id=++request.current;
    const hashes=await snapshot(demoOld);
    if(id!==request.current)return;
    setSession(id);setLoading(false);setError('');setRoot('');
    setOpened({demo:true,title:'Dashboard review',files:demoNew,skipped:[],demoRef:{version:2,projectId:crypto.randomUUID(),key:'external',root:'',hashes,paths:['src/dashboard.js'],included:[],task:'Update the dashboard title',acceptance:'Only the owner can edit.'}});
  }
  async function open(input, folder = false,refresh=false,handle=null) {
    if (!input || (folder && !input.length)) return;
    const id = ++request.current;
    stage(null);
    setError('');
    setLoading(true);
    try {
      if (!folder && input.size > 16 * 1024 * 1024) throw new Error('Choose a ZIP smaller than 16 MiB.');
      const { files, skipped, title } = folder ? await inspectFolder(input)
        : { files: inspectArchive(new Uint8Array(await input.arrayBuffer())), skipped: [], title: input.name };
      for(const p of files.keys())if(privateProjectPath(p)&&p!=='.env.example'){files.delete(p);if(skipped.length<30)skipped.push(p)}
      const standalone=await inspectKit(files);
      if(id!==request.current)return;
      if(standalone&&!standalone.legacy){
        await preview({standalone,files,title,skipped},id,refresh,handle);
        return;
      }
      let project = null;
      try { project = readProjectManifest(files); } catch { /* An ordinary project ZIP can still be inspected. */ }
      const known = project && configurationIds.has(project.configuration);
      const baselines = known ? await Promise.allSettled([
        prepareProject(project.configuration, []).then(describeBaseline), historicalBaseline(project.configuration), catalogBaseline(project),
      ]) : [];
      const [current, historical, fingerprint] = baselines.map((result) => result.status === 'fulfilled' ? result.value : null);
      const reviewed = project ? await reviewProject(files, [current, historical, fingerprint].filter(Boolean)) : { project: null, baseline: null, changes: [] };
      const studioPilot=['grant-tracker-local','construction-local','recruitment-docker-auth','restaurant-docker-auth'].includes(project?.configuration);
      const upgrades = reviewed.baseline && current && (historical&&reviewed.baseline.baselineId === historical.baselineId||fingerprint?.baselineId===reviewed.baseline.baselineId&&(fingerprint.revision==='4e58df9'||studioPilot&&fingerprint.revision==='7d86929'))
        && reviewed.baseline.baselineId !== current.baselineId
        ? compareUpgrade(reviewed, current) : [];
      if (id === request.current) {
        const checklist = readProjectPlan(files.get(projectPlanPath));
        let delivery = null, warning='';
        if (known && files.has(deliveryPath)) {
          try { delivery = readDelivery(files.get(deliveryPath), project.configuration); }
          catch (cause) { warning=cause.message; }
        }
        const states = deliveryStatus(delivery?.tasks ?? []);
        const active = delivery?.tasks.find(({ id }) => id === delivery.selected && states.get(id) === 'ready')
          ?? delivery?.tasks.find(({ id }) => states.get(id) === 'ready');
        let blueprint=null;
        if(known&&files.has('BLUEPRINT.json')){
          try{
            const {parseBlueprint}=await import('../catalog/blueprint.mjs');
            const value=parseBlueprint(new TextDecoder('utf-8',{fatal:true}).decode(files.get('BLUEPRINT.json')));
            if(value.configuration===project.configuration)blueprint=value;
          }catch{/* An invalid plan must not prevent file review. */}
        }
        const changed=new Set(reviewed.changes.map(c=>c.path));
        const touched=delivery?.tasks.filter(t=>taskAreas(project.configuration).some(a=>
          a.id===t.area&&[...a.sources,...a.tests].some(p=>changed.has(p))))??[];
        if(id!==request.current)return;
        await preview({ ...reviewed,warning,standalone,blueprint,touched,active, files, current, upgrades, checklist, delivery, known, title, skipped },id,refresh,handle);
      }
    } catch (error) {
      if (id === request.current) setError(error instanceof Error ? error.message : 'Unable to open the ZIP.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  async function exportProject(upgrade) {
    setError('');
    try {
      const files = upgrade ? await applyUpgrade(opened.files, opened.current, opened.upgrades, choices)
        : await stampProject(opened.files, opened.baseline.files);
      downloadArchive(archiveProject(files), `${opened.project.configuration}-${upgrade ? 'upgraded' : 'versioned'}.zip`);
    } catch (error) { setError(error.message); }
  }

  return <section className="project-import configure-panel" aria-labelledby="open-project-heading">
    <div className="action-row">
      <h1 id="open-project-heading" tabIndex={-1} ref={heading}>Open existing project</h1>
      <button type="button" className="secondary" onClick={onClose}>Close project</button>
    </div>
    <p>Continue work from a folder or ZIP. Compare edits and recover files in this tab. Starting from scratch? <a href={routeHref('catalog')}>Browse the starter catalog</a>.</p>
    {!opened&&!loading&&<button type="button" className="secondary" onClick={demo}>Try recovery with sample files</button>}
    <p><a href={siteHref('resume-benchmark.json')}>Resume and upgrade benchmark results</a> · <a href={siteHref('recovery-benchmark.json')}>Compare repair prompt inputs</a> · <a href={siteHref('team-benchmark.json')}>Compare team prompt inputs</a></p>
    <details className="insights"><summary>Recent workspaces · {recent.length}</summary>
     <p>Choose saved notes, then open the matching project. Source stays on your device. Removing a workspace retains separate checkpoint and usage histories.</p>
     {recent.map(w=><article key={w.project}><b>{w.name}</b> · {w.stack.join(' / ')} · {w.tasks.filter(t=>t.state==='Completed').length}/{w.tasks.length} completed · {new Date(w.time).toLocaleString()}
     <button onClick={()=>{pick(w);stage(null)}}>Choose workspace</button>
     <button onClick={async()=>{try{list(await localWorkspace(w.project));pick(null);stage(null)}catch{setError('Unable to remove workspace.')}}}>Forget workspace</button></article>)}
     <label>Restore WORKSPACE.json<input type="file" accept=".json" onChange={async e=>{
      const f=e.target.files[0];e.target.value='';if(!f)return;
      try{if(f.size>2097152)throw Error();pick(workspace.parse(JSON.parse(await f.text())));stage(null)}
      catch{setError('Invalid or oversized workspace backup.')}
     }}/></label>
    </details>
    {selected&&<p>Opening {selected.name} · select matching files below. <button onClick={()=>{pick(null);stage(null)}}>Cancel restore</button></p>}
    {typeof window.showDirectoryPicker==='function'&&<button disabled={loading} onClick={folder}>{directory?'Refresh connected folder':'Connect read-only folder'}</button>}
    {directory&&<button onClick={()=>connect(null)}>Disconnect folder</button>}
    {opened&&!selected&&!opened.standalone?.legacy&&<details className="insights"><summary>Refresh project and review changes</summary>
     <p>Choose the updated copy to preserve your workspace. Opening a new project below starts a separate session.</p>
     <label>Updated ZIP<input type="file" accept=".zip" onChange={e=>{open(e.target.files[0],false,true);e.target.value=''}}/></label>
     {folderPicker&&<label>Updated folder<input type="file" webkitdirectory="" onChange={e=>{open(Array.from(e.target.files),true,true);e.target.value=''}}/></label>}
    </details>}
    {pending&&<section className="insights"><h3>Compare before opening</h3>
     <p>{pending.saved.name} → {pending.next.title} · {pending.delta.unchanged} unchanged · {pending.delta.changes.length} changes · {pending.saved.runs.length} saved sessions. Confirm these belong to the same project. Previous verification resets.</p>
     {pending.delta.changes.map(c=><p key={c.path}>{c.kind} · {c.path}</p>)}
     <button onClick={async()=>{try{
      const w=pending.refresh?draft.current:pending.saved;
      if(!w||w.root!==pending.saved.root)throw Error('Reselect the project.');
      await apply({...pending.next,prior:pending.refresh?(externalFiles??opened.files):null},pending.id,resume(w,pending.hashes),pending.handle);
     }catch(e){setError(e.message)}}}>Accept reviewed copy</button>
     <button onClick={()=>stage(null)}>Keep current project</button></section>}
    <label>Project ZIP <input type="file" accept=".zip,application/zip" onChange={event=>{void open(event.target.files?.[0]);event.target.value=""}} /></label>
    {folderPicker ? <label>Project folder <input type="file" webkitdirectory=""
      onChange={event=>{void open(Array.from(event.target.files),true);event.target.value=""}} /></label>
      : <p>This browser supports ZIP import for existing projects.</p>}
    {!opened&&!loading&&<Combine/>}
    {opened?.standalone?.kit&&opened.files.has('doctor.py')?<FirstRun key={'setup-'+session} kit={opened.standalone.kit} opened/>:
      opened?.known&&opened.files.has('doctor.mjs')&&configurationIds.has(opened.project.configuration)?<FirstRun key={'setup-'+session} resolved={catalog.resolve(opened.project.configuration)} opened/>:null}
    <LogReview runtime={opened?.standalone?.kit.runtime}/>
    {opened?.known&&<FeatureUpgrade key={'upgrade-'+session} catalog={catalog} opened={opened} prepare={prepareProject}/>}
    {opened&&(opened.known||opened.standalone)?<><HealthSummary opened={opened} state={verification}/>{!opened.standalone?.legacy&&<WorkPlanner draftRef={draft} key={session} opened={opened} verification={verification}/>}</>:opened&&<section id="studio-overview" className="health-guide">
      <h2>{opened.demo?'Practice recovering a project':'Work on your own project'}</h2>
      <p>{opened.title} · {externalFiles.size} files. Start with one change, then review the files your AI will see.</p>
      {roots(opened.files).length>1&&<label>Application folder<select value={root} onChange={e=>{setRoot(e.target.value);stage(null);setOpened({...opened,workspace:null,prior:null})}}>{roots(opened.files).map(r=><option key={r} value={r}>{r||'Entire project'}</option>)}</select><small>Switching folders clears unsaved notes.</small></label>}
      <WorkPlanner draftRef={draft} key={session+root} opened={{...opened,external:true,root,files:externalFiles,allFiles:opened.files}} verification={verification}/>
    </section>}
    <History configuration={opened?.known?opened.project.configuration:null}/>
    {loading && <p role="status">Reading project files…</p>}
    {error && <p role="alert">{error}</p>}
    {opened?.standalone&&<><ContinueKit verification={verification} key={session} review={opened.standalone} files={opened.files}/>
      {!!opened.skipped.length&&<p>Skipped private and generated files including {opened.skipped.slice(0,3).join(', ')}</p>}</>}
    {opened && !opened.demo && !opened.standalone?.changes && !root && <div key={'recovered-'+session} hidden={loading}>
      <h3>{opened.title}</h3>
      {opened.blueprint?<section><h4>Project blueprint</h4>
        <p>Next ready task / {opened.active?.text??'None'}</p>
        <p>Tasks whose files changed / {opened.touched.map(t=>t.text).join(', ')||'None detected'}. Verify each change before marking it complete.</p>
        <button className="secondary" onClick={()=>onPlan(opened.blueprint)}>Reopen blueprint</button>
        <p>This opens a fresh starter plan. Keep the original ZIP for your code edits.</p>
      </section>:opened.files.has('BLUEPRINT.json')&&<p>Blueprint unavailable or invalid. Continue with file review.</p>}
      {!externalFiles&&!opened.known&&<nav className="project-steps" aria-label="Continuation workspace">
        <a href="#open-project-heading">Overview</a><a href="#workspace-changes">Changes</a>
        {opened.known&&<a href="#continue-tasks">Tasks</a>}<a href="#resume-heading">AI handoff</a><a href="#local-checks" onClick={()=>{document.getElementById("local-checks").open=true;}}>Verification</a>
      </nav>}
      <div id="workspace-changes"/>
      {configurationIds.has(opened.project?.configuration) && <Diagnostics key={opened.project.configuration} configuration={opened.project.configuration} legacy/>}
      <p>{opened.project?.configuration ?? 'Project archive'} · {opened.files.size} files</p>
      {opened.skipped.length > 0 && <details><summary>Skipped files</summary>
        <p>Excluded dependency, build, database, or credential paths. Showing up to 30 paths.</p>
        <ul>{opened.skipped.map((path) => <li key={path}><code>{path}</code></li>)}</ul></details>}
      <RecoveredChecklist checklist={opened.checklist} selection={pendingChoice} onSelection={setPendingChoice}
        onUse={() => {
          setTask(pendingChoice);
          setChecks(opened.checklist?.checkedTask === pendingChoice ? opened.checklist.checks.join('\n') : '');
        }} />
      {!opened.baseline ? <>
        <p>Read-only inspection. No verified starter baseline was found. Use your own task baseline to compare edits.</p>
        <details><summary>Files in this archive</summary><ul aria-label="Archive files">
          {[...opened.files.keys()].map((path) => <li key={path}><code>{path}</code></li>)}
        </ul></details>
      </>
        : opened.changes.length === 0 ? <p>Project files match the verified starter baseline.</p>
          : <><h4>Review changes</h4>
            {!opened.baseline.files && <p>Verified from saved fingerprints. This version has file-level comparisons.</p>}
            {['added', 'modified', 'removed'].map((group) => {
              const changes = opened.changes.filter(({ status }) => status === group);
              if (!changes.length) return null;
              return <details key={group} open={group === 'modified'}><summary>{group} ({changes.length})</summary>
                <ul aria-label={`${group} files`}>{changes.map(({ path }) => {
                  const before = group === 'modified' && !privateProjectPath(path) ? opened.baseline.files?.get(path) : undefined;
                  return <li key={path}><code>{path}</code>{before !== undefined &&
                    <ChangedLines before={before} after={opened.files.get(path)} />}</li>;
                })}</ul></details>;
            })}
          </>}
      {opened.baseline?.files && opened.project.schemaVersion === 1 &&
        <button type="button" className="secondary" onClick={() => void exportProject(false)}>Download versioned copy</button>}
      {opened.upgrades.length > 0 && <section aria-labelledby="upgrade-heading">
        <h4 id="upgrade-heading">Review starter upgrade</h4>
        <p>Your original ZIP stays intact. Back up your database and follow the upgraded README before using existing data.</p>
        <ul>{opened.upgrades.map(({ path, status, blockedBy }) => <li key={path}>
          <code>{path}</code> {!opened.current.files.has(path)?'Removal':!Object.hasOwn(opened.baseline.hashes,path)?'New file':path.endsWith('.sql')?'Review migration':path.startsWith('package')?'Dependency update':'Updated'} / {status === 'apply' ? <span>Update from starter</span> :
            <><label>Resolve {path} <select value={choices.get(path) ?? ''} onChange={(event) =>
              setChoices(new Map(choices).set(path, event.target.value))}>
              <option value="">Choose a version</option><option value="local">Keep my change</option>
              <option value="upstream">Use starter change</option>
            </select></label>
            {blockedBy && <p>Using the starter version replaces the overlapping local paths {blockedBy.join(', ')}.</p>}
            <details><summary>Preview both versions</summary><div className="project-versions">
              <div><h5>Your version</h5><pre>{snippet(opened.files.get(path))}</pre></div>
              <div><h5>Starter version</h5><pre>{snippet(opened.current.files.get(path))}</pre></div>
            </div></details></>}
        </li>)}</ul>
        <button type="button" className="primary" disabled={opened.upgrades.some(({ path, status }) => status === 'conflict' && !choices.get(path))}
          onClick={() => void exportProject(true)}>Download upgraded ZIP</button>
      </section>}
      <details className="advanced-handoff" key={'advanced-'+session} open={!externalFiles}>
        <summary>Advanced handoff tools</summary>
        <p>Use a custom token limit, choose an agent or restore a resume checkpoint. This form keeps a separate draft.</p>
        <ResumeEditor verification={verification} key={session} opened={opened} task={task} setTask={setTask} checks={checks} setChecks={setChecks} makeHandoff={makeHandoff}
        areas={opened.baseline ? taskAreas(opened.project.configuration) : []} />
      </details>
    </div>}
  </section>;
}
