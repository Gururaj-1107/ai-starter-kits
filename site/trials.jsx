import React,{useState} from 'react';
import {trialResults,stages} from './trials.mjs';
import {downloadArchive} from './archive.mjs';
import './plan.css';
import Dashboard from './benchmark-dashboard.jsx';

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
 <div id="benchmarks" tabIndex={-1}><Dashboard/></div>
 </section>;
}
