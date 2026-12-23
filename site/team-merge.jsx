import React,{useState} from 'react';
import {downloadArchive} from './archive.mjs';
import {inspectArchive} from './project-import.mjs';
import {assess} from './project-evidence.mjs';
import {combine,compareTeam,prepare,conflictPrompt,reviewPrompt} from './team-merge.mjs';
import './team.css';
import {integrate,taskStatus} from './studio.mjs';

const names=['Original team ZIP','Teammate A','Teammate B'];
const checks=['Configuration and environment','Database and restart','Sign-in and account isolation','Build and automated tests','Remaining AI tasks reviewed','Demo rehearsed'];
const md=(name,text)=>downloadArchive(text,name+'.md','text/markdown');
const sideName=(map,path,name)=>name+(map.has(path)?'':' (delete)');
function Preview({data}){
 if(!data)return <p>File absent</p>;
 const sample=new TextDecoder().decode(data.slice(0,3000));
 return <pre>{sample.includes('\0')?'Binary file':sample}{data.length>3000?'...':''}</pre>;
}
function Progress({files}){
 const [summary,set]=useState('');
 if(!files.has('CONTEXT_MANIFEST.json'))return null;
 return <div><label>Import task progress.json<input type="file" accept=".json" onChange={async e=>{
  const input=e.target,file=input.files[0];if(!file)return;
  input.disabled=true;
  try{
   const manifest=JSON.parse(new TextDecoder().decode(files.get('CONTEXT_MANIFEST.json')));
   const tasks=manifest.tasks;
   if(file.size>32768||!Array.isArray(tasks)||tasks.length>8||!tasks.every((t,i)=>
    /^step-\d+$/.test(t.id)&&Array.isArray(t.prerequisites)&&t.prerequisites.length<=1&&
    t.prerequisites.every(id=>tasks.slice(0,i).some(o=>o.id===id))))throw Error();
   const {changes}=integrate({},JSON.parse(await file.text()),manifest);
   set(tasks.map(t=>t.id+' · '+taskStatus(t,changes,tasks)+' · '+t.owner+
    (t.prerequisites.length?' · Requires '+t.prerequisites.join(', '):'')).join('\n'));
  }catch{set('Use the progress file from this exact team plan.')}
  finally{input.value='';input.disabled=false}
 }}/></label><pre>{summary}</pre></div>;
}
function Dashboard({review,result}){
 const [state,set]=useState({}),[proof,show]=useState('Unverified');
 const checklist=checks.map(c=>'- ['+(state[c]?'x':' ')+'] '+c).join('\n');
 const prompt=reviewPrompt(review.rows);
 const lines=result.report.decisions.map(d=>'- '+d.path+' / '+d.source+(d.deleted?' (deleted)':'')+' / '+d.check);
 const report=['# Integration report','Base '+result.report.base,'ZIP '+result.report.result,
  'Imported verification (unsigned) '+proof,...lines,'## Manual checks',checklist,'## AI review',prompt].join('\n\n');
 return <section><h3>Project readiness</h3>
 <p>Combined copy ready. Earlier verification has been cleared. Run the checks in your trusted local copy and reopen it under Continue project if you make further edits.</p>
 <button onClick={()=>downloadArchive(result.bytes,'combined.zip')}>Download combined ZIP</button>
 <Progress files={result.files}/>
 <h4>Manual checks · {Object.values(state).filter(Boolean).length} of {checks.length}</h4>
 {checks.map(c=><label className="tm-check" key={c}><input type="checkbox" checked={!!state[c]} onChange={e=>set({...state,[c]:e.target.checked})}/>{c}</label>)}
 <label>Import verification.json for this copy<input type="file" accept=".json" onChange={async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.disabled=true;
  const input=e.target;
  try{
   if(file.size>131072)throw Error();
   const status=await assess({...review.info,files:result.files},new Uint8Array(await file.arrayBuffer()));
   show(status.version===3?status.status:'Invalid or legacy report');
  }catch{show('Invalid')}finally{input.disabled=false;input.value=''}
 }}/></label>
 <p role="status">Imported checks · {proof} · Unsigned local evidence</p>
 <details><summary>Final AI review prompt</summary><pre>{prompt}</pre></details>
 <button onClick={()=>md('INTEGRATION_REPORT',report)}>Integration report</button>
 <button onClick={()=>md('DEMO_CHECKLIST','# Demo checklist\n\n'+checklist+'\n\nShow the original problem, working feature, test results, credits and known limits.')}>Demo checklist</button>
 <button onClick={()=>downloadArchive(JSON.stringify(result.report,null,2),'integration.json','application/json')}>Decision log</button>
 </section>;
}
export default function Combine(){
 const [inputs,set]=useState([]),[review,display]=useState(null),[choices,select]=useState(new Map());
 const [busy,wait]=useState(false),[error,warn]=useState(''),[result,finish]=useState(null);
 function reset(){display(null);select(new Map());finish(null);warn('')}
 async function run(action){
  wait(true);warn('');
  try{await action()}catch(e){warn(e.message)}finally{wait(false)}
 }
 async function read(file){
  if(!file||file.size>16*1024*1024)throw Error('Choose a ZIP up to 16 MiB.');
  return inspectArchive(new Uint8Array(await file.arrayBuffer()));
 }
 const missing=review?.rows.filter(r=>r.required&&!choices.has(r.path)).length;
 return <details className="tm-panel" id="combine-team"><summary>Combine team changes</summary>
 <p>Work privately in this tab. Use complete ZIPs with files at the root. Excluded private files, dependencies and old verification reports stay out. Inspect your project for sensitive data before sharing.</p>
 <fieldset disabled={busy}>
 <legend>1 · Prepare once before editing</legend>
 <p>Choose a versioned Starter Kits ZIP. Keep the downloaded team copy unchanged and send that same copy to both teammates. Keep TEAM_BASE.json in every return ZIP.</p>
 <label>Prepare shared ZIP<input type="file" accept=".zip" onChange={e=>{
  const file=e.target.files[0];e.target.value='';
  if(file)run(async()=>downloadArchive(await prepare(await read(file)),'team-base.zip'));
 }}/></label>
 </fieldset>
 <fieldset disabled={busy}><legend>2 · Bring back both projects</legend>
 <div className="tm-grid">{names.map((name,i)=><label key={name}>{name}<input type="file" accept=".zip" onChange={e=>{
  reset();set({...inputs,[i]:e.target.files[0]});
 }}/></label>)}</div>
 <button disabled={names.some((_,i)=>!inputs[i])} onClick={()=>run(async()=>{
  reset();display(await compareTeam(...await Promise.all(names.map((_,i)=>read(inputs[i])))));
 })}>Compare team files</button>
 </fieldset>
 {review&&<fieldset disabled={busy}><legend>3 · Review changes</legend>
 <p role="status">{review.rows.length} changed · {review.rows.filter(r=>r.conflict).length} conflicts · {missing} decisions remaining</p>
 <p>Choose a complete file for each conflict or high priority change. To preserve parts of both, edit a teammate copy outside the browser and compare again.</p>
 {review.rows.map(row=>{
  const p=row.path;
  return <details key={p}><summary>{row.conflict?'Conflict':row.level+' · '+row.source} / {p} {choices.has(p)?' · '+choices.get(p):row.required?' · Review required':''}</summary>
  <p>{row.category} · {row.check}</p>
  <label>Use file from<select value={choices.get(p)??''} onChange={e=>{
   const next=new Map(choices);if(e.target.value)next.set(p,e.target.value);else next.delete(p);select(next);finish(null);
  }}><option value="">{row.required?'Choose a copy':'Automatic · '+row.source}</option>
  {[[review.base,'Original'],[review.a,'A'],[review.b,'B']].map(([map,name])=><option key={name} value={name}>{sideName(map,p,name)}</option>)}</select></label>
  <div className="tm-grid">{[review.base,review.a,review.b].map((m,i)=><div key={i}><strong>{names[i]}</strong><Preview data={m.get(p)}/></div>)}</div>
  {row.conflict&&<details><summary>Conflict prompt</summary><pre>{conflictPrompt(row)}</pre></details>}
  </details>;
 })}
 <button disabled={!!missing} onClick={()=>run(async()=>finish(await combine(review,choices)))}>Prepare combined project</button>
 </fieldset>}
 {busy&&<p role="status">Checking files...</p>}{error&&<p role="alert">{error}</p>}
 {result&&<Dashboard review={review} result={result}/>}
 </details>;
}
