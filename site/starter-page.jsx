import React,{useEffect,useState} from 'react';
import {routeHref,siteHref} from './routes.mjs';
import {architecture} from './architect.mjs';
import {projectSetup} from './project-setup.mjs';
import {configurationTraits} from '../catalog/recommend-project.mjs';
import './plan.css';

export default function StarterPage({catalog,id,initialPreset,prepare,navigate,matches}){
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
 if(!t)return <section><h1 id="starter-heading" tabIndex={-1}>Starter unavailable</h1><a href={routeHref('catalog')} onClick={navigate}>Browse starters</a></section>;
 const resolved=catalog.resolve(preset);
 const {workflow,steps}=projectSetup(resolved);
 const screenshot=t.presentation?.screenshot??(['construction','practice','roadmap','hackathon-team','grant-tracker','assets','career'].includes(id)?'workflows/'+id+'.jpg':null);
 const traits=configurationTraits(resolved);
 const match=matches.eligible.find(r=>r.configuration.id===preset);
 return <section className="starter-page">
   <a href={routeHref('catalog')} onClick={navigate}>All starters</a>
   <h1 id="starter-heading" tabIndex={-1}>{t.name}</h1><p>{t.description}</p>
   <div className="arc-grid"><article className="arc-block">
     {screenshot&&<img style={{width:'100%'}} src={siteHref(screenshot)} alt={t.name+' workspace'}/>}
     <h2>First workflow</h2><ol>{workflow?.actions?.map(a=><li key={a}>{a}</li>)}</ol><p>{workflow?.result}</p>
     <label>Configuration<select value={preset} onChange={e=>choose(e.target.value)}>{t.configurations.map(c=><option key={c.id}>{c.id}</option>)}</select></label>
     <p>{traits.database} / {traits.auth} / {traits.needsDocker?'Requires Docker':'Local Node.js'}</p>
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
     <h3>Get running</h3>{steps.map((step,i)=><details key={i}><summary>{i+1}. {step.label}</summary><pre>{step.commands?.join('\n')}</pre></details>)}
   </article></div>
 </section>;
}
