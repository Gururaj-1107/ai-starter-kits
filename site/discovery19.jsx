import React,{useState,useEffect} from 'react';
import {kits} from '../kits/catalog.mjs';
import {fit} from './fit.mjs';
import {routeHref,siteHref} from './routes.mjs';

const fields={
 Language:['Any','React','Python','Go','Java'],Database:['Any','SQLite','PostgreSQL','DuckDB'],
 Docker:['Any','Available and required','Unavailable'],Authentication:['Any','Require sign-in','Anonymous'],
 Experience:['Any','Beginner','Intermediate','Advanced'],Time:['Any','One evening','Weekend','Longer'],
 Purpose:['Any','Hackathon','Academic','Portfolio','Independent'],Environment:['Any','Offline after setup','Hosting planned']
};
export function matches(templates,brief,prefs){
 const results=[];
 for(const t of [...templates,...kits]){
  const match=fit(brief,t);
  if(!match.allowed)continue;
  for(const preset of t.configurations??[null]){
   const stack=t.stack.toLowerCase(),mods=preset?.modules;
   const docker=mods?mods.deployment.startsWith('docker'):t.runtime.includes('Docker');
   const auth=!!mods?.auth.startsWith('better-auth');
   const localOnly=!!mods?.chatbot.startsWith('no-chatbot')||(!mods&&!/api key|internet required/i.test(t.design));
   const language=prefs.Language;
   if(language&&!stack.split(/[^a-z]+/).includes(language.toLowerCase())||prefs.Database&&!stack.includes(prefs.Database==='PostgreSQL'?'postgres':prefs.Database.toLowerCase())||
     prefs.Docker&&(prefs.Docker==='Unavailable')===docker||match.noDocker&&docker||match.requireDocker&&!docker||
     prefs.Authentication&&(prefs.Authentication==='Require sign-in')!==auth||prefs.Environment==='Offline after setup'&&!localOnly)continue;
   const depth=Number(auth)+Number(docker)+Number(!localOnly);
   const simple=prefs.Time==='One evening'||prefs.Purpose==='Hackathon'||prefs.Experience==='Beginner';
   const target=simple?0:prefs.Time==='Weekend'||prefs.Experience==='Intermediate'?1:2;
   const bonus=Number(prefs.Purpose==='Academic'&&/education|study|school/i.test(t.domain+' '+t.name))+Number(prefs.Purpose==='Portfolio'&&!!t.presentation)+Number(prefs.Purpose==='Independent'&&localOnly);
   const score=match.score*5+bonus+(prefs.Environment==='Hosting planned'&&docker?2:0)-(prefs.Time||prefs.Experience||simple?Math.abs(target-depth):depth*.1);
   results.push({score,t,preset:preset?.id,match,docker,auth,depth});
  }
 }
 return results.sort((a,b)=>b.score-a.score).filter((r,i,list)=>list.findIndex(x=>x.t.id===r.t.id)===i).slice(0,3);
}

export default function Discovery({catalog,brief,setBrief,navigate,search}){
 const [prefs,set]=useState({}),[show,toggle]=useState(false),[recent,list]=useState([]);
 useEffect(()=>{
  let active=true;
  const refresh=()=>import('./workspace18.mjs').then(m=>m.localWorkspace()).then(rows=>{if(active)list(rows.slice(0,3))}).catch(()=>{});
  refresh();window.addEventListener('studio-saved',refresh);
  return ()=>{active=false;window.removeEventListener('studio-saved',refresh)};
 },[]);
 const rows=show?matches(catalog.templates,brief,prefs):[];
 function choose(key,value){set({...prefs,[key]:value==='Any'?'':value});toggle(true)}
 return <>
 <section id="find-starter" className="finder19">
 <small className="open-label">PROJECT FINDER</small>
 <h2>What are you building?</h2>
 <form onSubmit={e=>{e.preventDefault();toggle(true)}}>
 <label><span>Describe your project</span><textarea maxLength={1500} rows={2} placeholder="A shift scheduler that flags overlapping shifts…" value={brief} onChange={e=>setBrief(e.target.value)}/></label>
 <div className="layer-tabs">{fields.Language.slice(1).map(lang=><button type="button" key={lang} aria-pressed={prefs.Language===lang} onClick={()=>choose('Language',prefs.Language===lang?'':lang)}>{lang}</button>)}</div>
 <details><summary>Time, experience and requirements</summary><div className="finder-options">{Object.entries(fields).map(([key,options])=><label key={key}>{key}<select value={prefs[key]||'Any'} onChange={e=>choose(key,e.target.value)}>{options.map(v=><option key={v}>{v}</option>)}</select></label>)}</div>
 <p>Setup complexity reflects Docker, authentication and extra services. Hosting requires separate configuration. Check offline dependencies in the starter guide.</p></details>
 <button className="primary">Suggest projects</button> <button type="button" className="text-button" onClick={search}>Explore brief in catalog →</button>
 </form>
 {show&&<><h3>Closest matches</h3><div className="finder-options">{rows.map(({t,preset,match,docker,auth,depth})=><article key={t.id}>
 <small>{['Simple','Moderate','Advanced'][Math.min(2,depth)]} setup · {t.runtime||'React'}</small>
 <h3><a href={routeHref('starter',{id:t.id,...(preset?{preset}:{})})} onClick={navigate}>{t.name} ↗</a></h3>
 <p>{t.description}</p><p>{docker?'Docker':'Local runtime'} · {auth?'Better Auth':'No sign-in module'}</p>
 {match.hits.length>0?<p>Matches {match.hits.join(', ')}</p>:<p>Suggested by setup. Review the domain fit.</p>}
 {!!match.gaps.length&&<p>Confirm support for {match.gaps.join(', ')}</p>}</article>)}</div>
 {!rows.length&&<p>No compatible match. Relax a requirement or edit the brief.</p>}<button type="button" className="text-button" onClick={()=>{set({});toggle(false)}}>Clear preferences</button></>}
 </section>
 {!!recent.length&&<section className="finder19"><h2>Continue building</h2>{recent.map(w=><p key={w.project}><strong>{w.name}</strong> · {w.stack.join(' / ')} · {w.tasks.filter(t=>t.state!=='Completed').length} remaining · {w.tasks.filter(t=>t.state==='Ready for verification').length} awaiting checks</p>)}
 <a href={routeHref('open')} onClick={navigate}>Open recent workspaces to resume, back up or forget →</a></section>}
 </>
}
