import React,{useState} from 'react';
import {additions,planUpgrade,finishUpgrade} from './feature-upgrade.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {changePreview} from './resume-review.mjs';
import {inspectArchive} from './project-import.mjs';

function Conflict({row,value,resolve}){
 return <fieldset>
  <legend>{row.path}</legend>
  <div className="project-versions">
   <label>Your version<pre>{row.local??(row.missing?'Deleted':'Binary file')}</pre></label>
   <label>Starter version<pre>{row.next}</pre></label>
  </div>
  <label>Resolve {row.path}
   <select value={!value?'':value==='replace'?'replace':'manual'} onChange={e=>resolve(e.target.value==='manual'?{text:''}:e.target.value)}>
    <option value="">Choose a resolution</option>
    <option value="replace">Use starter version and back up mine</option>
    <option value="manual">Supply complete merged text</option>
   </select>
  </label>
  {value?.text!==undefined&&<label>Merged file<textarea rows={10} value={value.text} onChange={e=>resolve({text:e.target.value})}/></label>}
 </fieldset>
}

export default function FeatureUpgrade({catalog,opened,prepare}){
 const id=opened.project.configuration;
 const options=additions(catalog,id);
 const [to,setTo]=useState(options[0]?.id);
 const [plan,setPlan]=useState(null), [choices,setChoices]=useState(new Map());
 const [busy,setBusy]=useState(false), [error,setError]=useState(''), [success,setSuccess]=useState(false);
 const supported=opened.current&&opened.baseline?.baselineId===opened.current.baselineId&&opened.baseline.files;
 const conflicts=plan?.rows.filter(r=>r.status==='Conflict')??[];
 const unresolved=conflicts.filter(r=>{const c=choices.get(r.path);return c!=='replace'&&!c?.text?.trim()});
 function clear(){
  setError('');setSuccess(false);setPlan(null);setChoices(new Map());
 }
 async function run(download){
  setBusy(true);setError('');setSuccess(false);
  try{
   if(!download){clear();setPlan(await planUpgrade(catalog,opened,to,prepare));return}
   const bytes=archiveProject(await finishUpgrade(plan,choices));
   inspectArchive(bytes);
   downloadArchive(bytes,to+'-upgraded.zip');
   setSuccess(true);
  }catch(err){setError(err.message)}finally{setBusy(false)}
 }
 return <section className="health-guide feature-upgrade">
  <h3>Add features</h3>
  <p>Installed in {id} · {catalog.resolve(id).features.map(f=>f.label).join(', ')||'Base starter'}</p>
  {!supported?<p>Open a project with a recognized current baseline first. Review older versions separately.</p>:
   !options.length?<p>No tested additions for this preset. Keep your configuration or plan a manual change.</p>:<>
    <p>Only presets that keep your stack and all installed features are available. Files stay in this browser.</p>
    <label>Features to add <select disabled={busy} value={to} onChange={e=>{clear();setTo(e.target.value)}}>
     {options.map(o=><option key={o.id} value={o.id}>{o.added.map(f=>f.label).join(' + ')}</option>)}
    </select></label>
    <button className="secondary" disabled={busy} onClick={()=>run(false)}>Preview upgrade</button>
    {plan&&<>
     <h4>{id} → {to}</h4>
     <ul>{plan.choice.added.map(f=><li key={f.id}><strong>{f.label}</strong> · v{f.version} · <code>{f.route}</code></li>)}</ul>
     <p>Project metadata and task guides will be refreshed. Replaced reports and conflict originals are saved under <code>upgrade-backups/</code>.</p>
     {['Add','Update','Merge','Preserve'].map(status=>{
      const rows=plan.rows.filter(row=>row.status===status);
      return rows.length>0&&<details key={status}><summary>{status} · {rows.length} files</summary>
       <ul>{rows.map(row=><li key={row.path}>{row.path}
        {['Update','Merge'].includes(status)&&<pre>{changePreview(opened.files.get(row.path),plan.output.get(row.path))??'Large or binary change. Review in the extracted copy.'}</pre>}
       </li>)}</ul></details>
     })}
     {conflicts.map(row=><Conflict key={row.path} row={row} value={choices.get(row.path)}
      resolve={v=>{setChoices(new Map(choices).set(row.path,v));setSuccess(false);setError('')}}/>)}
     <p role="status">{unresolved.length} unresolved conflicts. Handwritten merges need testing.</p>
     <p>Keep your original folder and database backup. Extract the new ZIP separately. Review UPGRADE_REPORT.md, restore settings and repeat verification. Previous results no longer apply.</p>
     <button className="primary" disabled={busy||!!unresolved.length} onClick={()=>run(true)}>Download upgraded ZIP</button>
     {success&&<p role="status">ZIP prepared. Reopen the upgraded project here after testing.</p>}
    </>}
    {error&&<p role="alert">{error}</p>}
   </>}
 </section>
}
