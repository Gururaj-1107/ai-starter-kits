import React,{useState} from 'react';
import {trialResults,stages} from './trials.mjs';
import {downloadArchive} from './archive.mjs';
import './plan.css';
import {siteHref} from './routes.mjs';
const siteReport=siteHref('standalone-benchmark.json');
import Dashboard from './benchmark-dashboard.jsx';

const steps=['Discover a starter','Download the ZIP','Verify first run','Prepare an AI task','Submit a template','Respond to a review'];
function Feedback(){
 const [answers,change]=useState({});
 const [sent,report]=useState(false);
 return <details id="feedback" className="arc-block" open={location.hash==='#feedback'}>
 <summary>Optional workflow feedback</summary>
 <p>Report only steps you tried. This tab keeps your selections until refresh. The download contains only step names and selected outcomes. Nothing is sent automatically.</p>
 <div className="arc-grid">{steps.map(step=><label key={step}>{step}
 <select value={answers[step]||''} onChange={e=>{report(false);change({...answers,[step]:e.target.value})}}>
 <option value="">Skipped</option>{['Completed','Needed help','Blocked by setup','Instructions unclear','Control unavailable','Unexpected result'].map(o=><option key={o}>{o}</option>)}
 </select></label>)}</div>
 <button disabled={!Object.values(answers).some(Boolean)} onClick={()=>{
   const rows=steps.filter(step=>answers[step]).map(step=>({step,outcome:answers[step]}));
   downloadArchive(JSON.stringify({version:1,rows},null,2),'workflow-feedback.json','application/json');report(true);
 }}>Download workflow feedback</button> <button onClick={()=>{change({});report(false)}}>Clear answers</button>
 {sent&&<p role="status">Review the downloaded file before sharing.</p>}</details>
}

export default function Trials(){
 React.useEffect(()=>{
   if(location.hash==='#benchmarks')document.getElementById('benchmarks')?.focus();
 },[]);
 const [rows,set]=useState([]),[error,warn]=useState('');
 const result=trialResults(rows);
 function submit(e){
   e.preventDefault();
   const form=e.currentTarget,data=Object.fromEntries(new FormData(form));
   const number=k=>data[k]?Number(data[k]):null;
   try{
     const next=trialResults([...rows,{kind:data.kind,audience:data.audience,outcome:data.outcome,blocker:data.blocker,
       comprehension:data.comprehension,usage:number('usage'),durations:Object.fromEntries(stages.map(k=>[k,number(k)]))}]);
     set(next.rows);warn('');form.reset();
   }catch{warn('Check each duration. Independent completion needs five timings and no blocker.');}
 }
 const select=(key,label,choices)=><label>{label}<select name={key}>{choices.map(c=><option key={c}>{c}</option>)}</select></label>;
 return <section className="architect"><h1 id="trials-heading" tabIndex={-1}>Usability sessions</h1>
 <p>Ask for consent before recording an observed session. Record seconds spent per stage. Leave skipped steps blank. Everything stays in this tab until you download the report. Refreshing clears all entries.</p>
 <Feedback/>
 <form className="arc-block" onSubmit={submit}><div className="arc-grid">
 {select('kind','Evidence',['Simulation','Observed'])}
 {select('audience','Audience',['Student','Hackathon participant','Developer'])}
 {stages.map(stage=><label key={stage}>{stage} (seconds)<input name={stage} type="number" min="0" max="86400"/></label>)}
 {select('outcome','Outcome',['Blocked','Assisted','Independent'])}
 {select('comprehension','Could they explain the prompt?',['Unsure','Clear','Unclear'])}
 {select('blocker','Main obstacle',['None','Discovery','Setup','Customization','Export','Resume','Prompt','Other'])}
 <label>Optional actual agent tokens reported by participant<input name="usage" type="number" min="0" max="100000000"/></label>
 </div><button disabled={rows.length===6}>Record session locally</button></form>
 {error&&<p role="alert">{error}</p>}
 <h2>Session summary</h2>
 <p role="status">{result.observed} observed / {result.simulations} simulated / {result.independentWithin15Minutes} independent observed completions within 15 minutes.</p>
 <p>Reported totals cannot establish savings without a matched comparison.</p>
 {rows.map((r,i)=><p key={i}>{r.kind} / {r.audience} / {r.outcome} / {r.blocker} <button onClick={()=>set(rows.filter((_,n)=>n!==i))}>Remove session {i+1}</button></p>)}
 <button disabled={!rows.length} onClick={()=>downloadArchive(JSON.stringify(result,null,2),'sessions.json','application/json')}>Download anonymous report</button>
 <a href={siteReport}>Download input estimates for standalone projects and correction prompts</a>
 <p>Correction cases compare a selected issue with the same issue plus all starter source files. These estimates exclude agent reads and replies.</p>
 <div id="benchmarks"  tabIndex={-1}><Dashboard/></div>
 </section>;
}
