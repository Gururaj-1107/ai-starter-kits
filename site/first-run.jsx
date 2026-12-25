import React,{useState} from 'react';
import {launchGuide,parseSetup,remedy,setupPrompt} from '../catalog/launch.mjs';
import {routeHref} from './routes.mjs';
import './first-run.css';

function Copy({text,label}){
 const [status,say]=useState('');
 return <div className="run-copy"><code>{text}</code>
 <button type="button" className="secondary" onClick={async()=>{
  try{await navigator.clipboard.writeText(text);say('Copied')}catch{say('Select and copy manually')}
 }}>{label}</button><small role="status">{status}</small></div>;
}
function Report({guide}){
 const [report,show]=useState(null),[error,warn]=useState(''),[limit,setLimit]=useState(2000);
 const [count,setCount]=useState(null);
 const code=report?.failures[0],prompt=code?setupPrompt(guide,code):'';
 return <div className="run-report">
  <h4>Optional setup check</h4>
  <p>Run before startup in a trusted folder. This replaces SETUP_REPORT.json. Review it privately before opening it here.</p>
  <Copy text={guide.check} label="Copy check"/>
  <label>Review SETUP_REPORT.json<input type="file" accept=".json" onChange={async e=>{
   const input=e.target,file=input.files[0];if(!file)return;
   input.disabled=true;show(null);warn('');setCount(null);
   try{
    if(file.size>4096)throw Error();
    const result=parseSetup(await file.text(),guide);
    if(result.failures.length){
     const {inputTokens}=await import('./tokenizer.mjs');
     setCount(inputTokens(setupPrompt(guide,result.failures[0])));
    }
    show(result);
   }catch{warn('Choose the setup report for this exact starter and run mode. Remove extra fields or rerun the checker.')}
   finally{input.disabled=false;input.value=''}
  }}/></label>
  {error&&<p role="alert">{error}</p>}
  {report&&<p role="status">{code?'Review these setup issues in order.':'Setup checks passed. Start the app and confirm the workflow.'} This local report does not prove the app works.</p>}
  {code&&<>
   <ol>{report.failures.map(c=><li key={c}>{remedy(guide,c)[0]} <small>{remedy(guide,c)[1]}</small></li>)}</ol>
   <p>Correct the first issue and repeat the check. If it persists, use this prompt.</p>
   <label>Repair input limit<select value={limit} onChange={e=>setLimit(+e.target.value)}>{[2000,4000,8000].map(v=><option key={v}>{v}</option>)}</select></label>
   {count<=limit&&<Copy text={prompt} label="Copy setup prompt"/>}
   <small>Estimated input for this prompt only · {count} tokens</small>
  </>}
 </div>;
}
export default function FirstRun({kit,resolved,opened=false,platform,onPlatform}){
 const [localOS,setOS]=useState(()=>/Win/.test(navigator.platform)?'Windows':/Mac/.test(navigator.platform)?'macOS':'Linux');
 const os=platform??localOS;
 const guide=launchGuide({kit,resolved,os});
 const key='starter-run-v1/'+guide.mode+'/'+guide.id;
 const [state,update]=useState(()=>{
  try{
   const items=JSON.parse(localStorage.getItem(key));
   if(Array.isArray(items)&&items.every(i=>Number.isInteger(i)&&i>=0&&i<6))return new Set(items);
  }catch{}
  return new Set();
 });
 const [stage,select]=useState(()=>{const i=guide.stages.findIndex((_,j)=>!state.has(j));return i<0?5:i});
 const [message,say]=useState('');
 function save(clear=false){
  try{
   if(clear){localStorage.removeItem(key);update(new Set());select(0)}
   else localStorage.setItem(key,JSON.stringify([...state]));
   say(clear?'Checklist removed.':'Saved on this device for this configuration.');
  }catch{say('Local storage unavailable. Progress remains in this tab.')}
 }
 return <details className="first-run" id="first-run"><summary>Run &amp; troubleshoot</summary>
 <p>Follow the guide or jump to any step. Personal reminders for {guide.id}.</p>
 <label>Guide platform<select value={os} onChange={e=>(onPlatform??setOS)(e.target.value)}>
 {['Windows','macOS','Linux'].map(s=><option key={s}>{s}</option>)}</select></label>
 <div className="run-nav">{guide.stages.map(([name],i)=><button type="button" key={name} aria-pressed={stage===i} onClick={()=>select(i)}>
 {state.has(i)?'✓':i+1} {name}</button>)}</div>
 {guide.stages.map(([name,help,commands],i)=><section hidden={i!==stage} key={name}>
  <h4>{name}</h4><p>{help}</p>
  {i===4&&<><h4>First workflow</h4><ol>{guide.flow.filter(Boolean).map((s,k)=><li key={k}>{s}</li>)}</ol>
  <p>Restart and confirm saved data or repeat the read-only sample. {guide.stop&&<>Stop the app with <code>{guide.stop}</code> before checking.</>} Use disposable data for tests.</p></>}
  {commands.map((c,k)=><Copy key={os+c+k} text={c} label={'Copy line '+(k+1)}/>)}
  {i===2&&<Report key={os} guide={guide}/>}
  {i===4&&<p>Automated evidence is separate. {opened?'Use the verification panel here to review verification.json.':<a href={routeHref('open')}>Reopen your project to check verification.json</a>}</p>}
  {i===5&&<Copy label="Copy next step" text="Read PROJECT.md and NEXT_TASK.md. Implement only the first ready task, preserve working features and run its acceptance checks. If no task is ready, report the missing requirement first."/>}
 </section>)}
 <div className="run-actions">
 <button type="button" onClick={()=>{
  const next=new Set(state);if(next.has(stage))next.delete(stage);else next.add(stage);
  update(next);say('Changes in this tab only.');if(next.has(stage)&&stage<5)select(stage+1);
 }}>{state.has(stage)?'Undo mark':'Mark done'+(stage<5?' and continue':'')}</button>
 <button type="button" className="secondary" onClick={()=>save()}>Save checklist</button>
 <button type="button" className="secondary" onClick={()=>save(true)}>Clear checklist</button>
 </div><small role="status">{state.size}/6 marked by you. {message}</small>
 </details>;
}
