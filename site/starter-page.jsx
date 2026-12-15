import React,{useEffect,useState} from 'react';
import {routeHref,siteHref} from './routes.mjs';
import {architecture} from './architect.mjs';
import {projectSetup} from './project-setup.mjs';
import {configurationTraits} from '../catalog/recommend-project.mjs';
import { QualityBadge } from './quality-score';
import { starterQuality } from './template-quality.mjs';
import './plan.css';
import {kits} from '../kits/catalog.mjs';
import StackKit from './stack-kit.jsx';

const demos={
  placement:['Create student profile','Apply to eligible drive','Shortlist candidate','Record placement'],
  freelance:['Create milestone','Send deliverable','Accept work','Issue invoice','Mark paid'],
  warehouse:['Receive 10 units at A','Transfer to B','Count 5 at A','Record adjustment'],
  submission:['Register team','Submit revision','Approve latest revision','Publish project'],
  roadmap:['Add a skill','Link a prerequisite','Master the prerequisite','Schedule review']
};
function Detail({t,preset,navigate}){
 const [index,advance]=useState(0);
 const [qty,setQty]=useState(4);
 const labels={placement:'Student GPA (minimum 6)',warehouse:'Units to transfer (10 available)',freelance:'Fee in dollars',submission:'Team size (maximum 5)',roadmap:'Hours per skill'};
 const progress={
   warehouse:'Bin A '+(index>=3?5:index>=2?10-qty:index===1?10:0)+' / B '+(index>=2?qty:0)+(index>=4?' / Adjustment '+(qty-5):''),
   freelance:'Outstanding $'+(index===4?qty:0)+' / Received $'+(index===5?qty:0),
   placement:qty<6?'Ineligible for this drive':'Eligible for this drive',
   submission:qty>5?'Reduce team size to register':index===4?'Published':'Private',
   roadmap:'Study hours completed '+(index>=3?qty:0)+' of '+(2*qty)
 };
 const denied=(t.id==='placement'&&index===1&&qty<6)||(t.id==='submission'&&qty>5)||(t.id==='warehouse'&&qty>10);
 const steps=demos[t.id];
 const team=t.stack.includes('postgres');
 return <details className="kit-detail"><summary>Workflow and setup</summary>
   <p>{team?'Team / Docker and PostgreSQL':'Local / SQLite'} / {t.configurations.length} configurations</p>
   <p>React interface / Express API / {team?'PostgreSQL':'SQLite'}</p>
   <p>Included / {t.capabilities.join(', ')}</p>
   {steps&&<section><strong>Quick calculation</strong><p>Simulated with sample data in this tab.</p>
     <label>{labels[t.id]}<input type="number" min={1} max={10000} value={qty} onChange={e=>{setQty(Math.min(10000,Math.max(1,Math.floor(Number(e.target.value)))));advance(0);}}/></label>
     <p aria-live="polite">{progress[t.id]}</p>
     <progress value={index} max={steps.length}/><ol>{steps.slice(0,index).map(step=><li key={step}>{step}</li>)}</ol>
     <button className="secondary" disabled={denied} onClick={()=>advance(index===steps.length?0:index+1)}>{steps[index]??'Reset example'}</button></section>}
   <a onClick={navigate} href={routeHref('build',{configuration:preset})}>View full setup and tests</a>
 </details>;
}

export default function StarterPage({catalog,id,initialPreset,prepare,navigate,matches,compared,setCompared,saved,setSaved}){
 const [notice,setNotice]=useState('');
 const [graph,set]=useState();
 const t=catalog.templates.find(x=>x.id===id);
 const [preset,choose]=useState(t?.configurations.find(c=>c.id===initialPreset)?.id??t?.defaultConfiguration);
 useEffect(()=>{
   if(!preset)return;
   let live=true;
   set(null);
   prepare(preset,[]).then(files=>architecture(files,catalog.resolve(preset))).then(g=>{if(live)set(g);}).catch(()=>{if(live)set(false);});
   return ()=>{live=false;};
 },[preset,catalog,prepare]);
 const kit=kits.find(item=>item.id===id);
 if(kit)return <StackKit key={kit.id} kit={kit} navigate={navigate}/>;
 if(!t)return <section><h1 id="starter-heading" tabIndex={-1}>Starter unavailable</h1><a href={routeHref('catalog')} onClick={navigate}>Browse starters</a></section>;
 const favorite=saved.includes(id);
 const comparing=compared.some(item=>item.starter.id===id);
 function toggleFavorite(){
   const next=favorite?saved.filter(value=>value!==id):[...saved,id];
   setSaved(next);
   try{localStorage.setItem('starter-favorites',JSON.stringify(next));}
   catch{setNotice('Favorites will last only until you close this page.');}
 }
 const resolved=catalog.resolve(preset);
 const {workflow,steps}=projectSetup(resolved);
 const screenshot=t.presentation?.screenshot??(['construction','practice','roadmap','hackathon-team','grant-tracker','assets','career'].includes(id)?'workflows/'+id+'.jpg':null);
 const traits=configurationTraits(resolved);
 const match=matches.eligible.find(r=>r.configuration.id===preset);
 return <section className="starter-page">
   <a href={routeHref('catalog')} onClick={navigate}>All starters</a>
   <h1 id="starter-heading" tabIndex={-1}>{t.name}</h1><p>{t.description}</p>
   <div className="arc-actions">
     <QualityBadge score={starterQuality(t)}/>
     <button className="secondary" aria-pressed={favorite} onClick={toggleFavorite}>{favorite&&<span aria-hidden="true">✓ </span>}Favorite</button>
     <button className="secondary" aria-pressed={comparing} disabled={!comparing && compared.length>=3}
       onClick={()=>setCompared(comparing?compared.filter(item=>item.starter.id!==id):[...compared,{starter:t,preset}])}>
       {comparing&&<span aria-hidden="true">✓ </span>}Compare
     </button>
     {compared.length>0&&<a href={routeHref('catalog')} onClick={navigate}>View comparison ({compared.length}/3)</a>}
   </div>
   {notice&&<p role="status">{notice}</p>}
   <div className="arc-grid"><article className="arc-block">
     {screenshot&&<img style={{width:'100%'}} src={siteHref(screenshot)} alt={t.name+' workspace'}/>}
     <h2>First workflow</h2>{!workflow && <p>{t.presentation?.demo||t.description}</p>}<ol>{workflow?.actions?.map(a=><li key={a}>{a}</li>)}</ol><p>{workflow?.result}</p>
     <label>Configuration<select value={preset} onChange={e=>{
       const next=e.target.value;
       choose(next);
       if(comparing)setCompared(compared.map(item=>item.starter.id===id?{...item,preset:next}:item));
       const url=new URL(location.href);
       url.searchParams.set('preset',next);
       history.replaceState(history.state,'',url);
     }}>{t.configurations.map(c=><option key={c.id}>{c.id}</option>)}</select></label>
     <p>{traits.database} / {traits.auth} / {traits.needsDocker?'Requires Docker':'Local Node.js'}</p>
     {resolved.features.length>0 && <p>Included features: {resolved.features.map(feature=>feature.label).join(', ')}</p>}
     {match?.requirementsCovered.length>0&&<p>{match.remaining} requirements need work or clarification.</p>}
     <div className="arc-actions"><a className="primary" onClick={navigate} href={routeHref('build',{configuration:preset})}>Configure starter</a>
      <a onClick={navigate} href={routeHref('demo',{starter:t.id})}>Try live demo</a>
      <a onClick={navigate} href={routeHref('plan')}>Plan a project</a></div>
   </article><article className="arc-block"><h2>Inside the project</h2>
     {graph===false?<p role="alert">Source pack unavailable. Reload to retry.</p>:!graph?<p role="status">Reading starter files...</p>:<>
       <p>{graph.System.map(g=>g.name+' ('+g.files.length+')').join(' / ')}</p>
       <h3>Database</h3>{graph.Database.map((x,i)=><p key={i}>{x.name}{x.links.length?' links to '+x.links.join(', '):''}</p>)}
       <details><summary>{graph.Requests.length} static API routes</summary>{graph.Requests.map((x,i)=><p key={i}>{x.name}</p>)}</details>
     </>}
     <Detail t={t} preset={preset} navigate={navigate}/>
     <h3>Get running</h3>{steps.map((step,i)=><details key={i}><summary>{i+1}. {step.label}</summary><pre>{step.commands?.join('\n')}</pre></details>)}
   </article></div>
 </section>;
}
