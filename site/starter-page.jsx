import {StarterSteps} from './assembly.jsx';
import {ArchitectureFlow} from './architecture-flow.jsx';
import {Discussion} from './discussion.jsx';
import React,{useEffect,useState} from 'react';
import {routeHref} from './routes.mjs';
import {architecture} from './architect.mjs';
import { ScreenshotPreview } from './screenshot-preview.jsx';
import {configurationTraits} from '../catalog/recommend-project.mjs';
import { QualityBadge } from './quality-score';
import { starterQuality } from './template-quality.mjs';
import './starter-page.css';
import {kits} from '../kits/catalog.mjs';
import StackKit from './stack-kit.jsx';

const demos={
  placement:['Create student profile','Apply to eligible drive','Shortlist candidate','Record placement'],
  freelance:['Create milestone','Send deliverable','Accept work','Issue invoice','Mark paid'],
  warehouse:['Receive 10 units at A','Transfer to B','Count 5 at A','Record adjustment'],
  submission:['Register team','Submit revision','Approve latest revision','Publish project'],
  roadmap:['Add a skill','Link a prerequisite','Master the prerequisite','Schedule review']
};
function Sample({t}){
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
 if (!steps) return null;
 return <details className="kit-detail"><summary>Try a sample calculation</summary>
   <section><p>Simulated with sample data in this tab.</p>
     <label>{labels[t.id]}<input type="number" min={1} max={10000} value={qty} onChange={e=>{setQty(Math.min(10000,Math.max(1,Math.floor(Number(e.target.value)))));advance(0);}}/></label>
     <p aria-live="polite">{progress[t.id]}</p>
     <progress value={index} max={steps.length}/><ol>{steps.slice(0,index).map(step=><li key={step}>{step}</li>)}</ol>
     <button className="secondary" disabled={denied} onClick={()=>advance(index===steps.length?0:index+1)}>{steps[index]??'Reset example'}</button></section>
 </details>;
}

function runtimeLabel(traits) {
  if (traits.deployment === 'docker') return 'Docker Compose';
  return traits.needsDocker ? 'Local Node.js + Docker database' : 'Local Node.js';
}

function TechnicalDetails({preset, catalog, prepare}) {
 const [graph,set]=useState();
 useEffect(()=>{
   if(!preset)return;
   let live=true;
   set(null);
   prepare(preset,[]).then(files=>architecture(files,catalog.resolve(preset))).then(g=>{if(live)set(g);}).catch(()=>{if(live)set(false);});
   return ()=>{live=false;};
 },[preset,catalog,prepare]);
 if (graph === false) return <p role="alert">Source files unavailable. Reopen this section to retry.</p>;
 if (!graph) return <p role="status">Reading starter files…</p>;
 return <div className="starter-source">
   <section>
     <h3>Source files</h3>
     <dl>{graph.System.map(group => <div key={group.name}>
       <dt>{group.name}</dt><dd>{group.files.length}</dd>
     </div>)}</dl>
   </section>
   {graph.Database.length > 0 && <section>
     <h3>Database tables</h3>
     <ul>{graph.Database.map((table, i) => <li key={i}><code>{table.name}</code>
       {table.links.length > 0 && ' links to ' + table.links.join(', ')}</li>)}</ul>
   </section>}
   <section>
     <h3>{graph.Requests.length} static API routes</h3>
     {graph.Requests.length > 0 && <ul>{graph.Requests.map((route, i) => <li key={i}><code>{route.name}</code></li>)}</ul>}
   </section>
 </div>;
}

export default function StarterPage({inspired,catalog,id,initialPreset,prepare,navigate,matches,compared,setCompared,saved,setSaved}){
 const [notice,setNotice]=useState('');
 const [showTechnical, setShowTechnical] = useState(false);
 const t=catalog.templates.find(x=>x.id===id);
 const [preset,choose]=useState(t?.configurations.find(c=>c.id===initialPreset)?.id??t?.defaultConfiguration);
 const kit=kits.find(item=>item.id===id);
 if(kit)return <StackKit inspired={inspired?.id===id?inspired:null} key={kit.id} kit={kit} navigate={navigate} {...{saved,setSaved,compared,setCompared}}/>;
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
 const match=matches.eligible.find(r=>r.configuration.id===preset);
 function selectPreset(event) {
   const next = event.target.value;
   choose(next);
   if (comparing) setCompared(compared.map(item=>item.starter.id===id?{...item,preset:next}:item));
   const url = new URL(location.href);
   url.searchParams.set('preset',next);
   history.replaceState(history.state,'',url);
 }
 function presetLabel(config) {
   const variant = catalog.resolve(config.id);
   const traits = configurationTraits(variant);
   const extras = variant.features.map(feature => feature.label);
   if (config.modules.chatbot.startsWith('article-qa@')) extras.push('Article Q&A');
   return [...extras, runtimeLabel(traits), traits.auth === 'account' ? 'Sign-in' : 'No sign-in'].join(' · ');
 }
 const traits = configurationTraits(resolved);
 return <section className="configure starter-overview" aria-labelledby="starter-heading">
   <div className="starter-toolbar">
     <a className="back-to-catalog" href={routeHref('catalog')} onClick={navigate}><span aria-hidden="true">← </span>All starters</a>
     {compared.length>0 && <a className="starter-comparison" href={routeHref('catalog')} onClick={navigate}>View comparison ({compared.length}/3)</a>}
     <button type="button" aria-pressed={favorite} onClick={toggleFavorite}>
       <svg aria-hidden="true" viewBox="0 0 24 24" fill={favorite?'currentColor':'none'}><path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5z"/></svg>
       Favorite
     </button>
     <button type="button" aria-pressed={comparing} disabled={!comparing && compared.length>=3}
       onClick={()=>setCompared(comparing?compared.filter(item=>item.starter.id!==id):[...compared,{starter:t,preset}])}>
       <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d={comparing?'M4 12l5 5L20 6':'M3 7h17l-4-4M21 17H4l4 4'}/></svg>
       Compare
     </button>
   </div>
   {notice&&<p role="status">{notice}</p>}
   <StarterSteps steps={[['starter-settings','Options'],...(demos[t.id]?[['starter-sample','Example']]:[]),['starter-internals','Architecture']]}/>
   <div className="configuration-intro" id="starter-settings">
     <div className="configuration-summary">
       <h1 id="starter-heading" tabIndex={-1}>{t.name}</h1>
       <div className="template-meta">
         {t.discovery?.genre && <span>{t.discovery.genre}</span>}
         <QualityBadge score={starterQuality(t)}/>
       </div>
       <p className="template-summary">{t.description}</p>
       {t.configurations.length > 1 && <label className="starter-preset">Configuration
         <select value={preset} onChange={selectPreset}>
           {t.configurations.map(config => <option key={config.id} value={config.id}>{presetLabel(config)}</option>)}
         </select>
       </label>}
       {match?.requirementsCovered.length>0 && <p>{match.remaining} requirements need work or clarification.</p>}
       <div className="detail-actions">
         <a className="primary" onClick={navigate} href={routeHref('build',{configuration:preset})}>Configure starter <span aria-hidden="true">→</span></a>
         <a className="secondary" onClick={navigate} href={routeHref('demo',{starter:t.id})}>Try live demo</a>
       </div>
     </div>
     {t.presentation && <figure className="template-preview"><ScreenshotPreview template={t}/></figure>}
   </div>
   <div id="starter-sample"><Sample t={t}/></div>
   <details id="starter-internals" className="starter-technical" onToggle={event=>setShowTechnical(event.currentTarget.open)}>
     <summary>Technical details</summary><ArchitectureFlow traits={traits}/>
     <p>React · Express · {traits.database==='postgres'?'PostgreSQL':'SQLite'} · {runtimeLabel(traits)}</p>
     {showTechnical && <TechnicalDetails key={preset} preset={preset} catalog={catalog} prepare={prepare}/>}
   </details>
 <Discussion target={'kit-'+id} config={preset}/>
 </section>;
}
