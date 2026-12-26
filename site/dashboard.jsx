import Insights from './usage.jsx';
import React,{useEffect,useState} from 'react';
import {workspaceRequest as api,useIdentity} from './session';
import {SignIn} from './login';
import {routeHref} from './routes.mjs';
import {transaction} from './local-shelf';
import {buildPlan,planWork} from './architect.mjs';
import {FirstTask} from './first-task.jsx';
import {agents} from '../catalog/blueprint.mjs';
import {downloadArchive,archiveProject} from './archive.mjs';
import './plan.css';
import './dashboard.css';

function favorites(){
 try{const a=JSON.parse(localStorage.getItem('starter-favorites')||'[]');return Array.isArray(a)?a:[]}catch{return []}
}
const endpoint='v1/projects';
function work(catalog,draft){
 return draft.blueprint?planWork(catalog.resolve(draft.configuration),draft.blueprint.requirements).tasks:draft.tasks;
}
export default function Dashboard({catalog,prepare,onOpen,navigate}){
 const {user,mode}=useIdentity();
 const [items,list]=useState([]),[collections,group]=useState({items:{}}),[stars,saveStars]=useState({items:[]});
 const [query,search]=useState(''),[sort,order]=useState('Recent'),[archive,showArchive]=useState(false);
 const [local,loadLocal]=useState([]),[message,say]=useState(''),[busy,setBusy]=useState(false);
 const [packet,setPacket]=useState(null),[agent,choose]=useState('Codex'),[history,versions]=useState(null);
 const [ready,loaded]=useState(false);
 const idToStarter=new Map(catalog.templates.map(t=>[t.id,t]));
 const localStars=favorites().filter(id=>idToStarter.has(id));
 async function run(action){
   if(busy)return;
   setBusy(true);say('');
   try{await action()}catch(e){say(e.message||'Could not update your workspace. Try refreshing.')}finally{setBusy(false)}
 }
 async function reload(){
   const [projects,metadata,bookmarks]=await Promise.all([api(endpoint+'?dashboard=1'),api('v1/collections'),api('v1/favorites')]);
   list(projects.projects);group(metadata);saveStars(bookmarks);loaded(true);
   versions(null);setPacket(null);
 }
 useEffect(()=>{if(user)void run(reload)},[user?.id]);
 async function saveInfo(row,changes){
   const ids=new Set(items.map(item=>item.id));
   const kept=Object.fromEntries(Object.entries(collections.items).filter(([id])=>ids.has(id)));
   kept[row.id]={...info(row),...changes};
   group(await api('v1/collections','PUT',{version:collections.version,items:kept}));
   setPacket(null);
 }
 function info(row){
   const stored=collections.items[row.id];
   return {collection:stored?.collection||'',archived:stored?.archived||false,revision:row.version,completed:stored?.revision===row.version?stored.completed:0};
 }
 async function rename(row){
   const title=prompt('New project name',row.title)?.trim();
   if(!title||title===row.title)return;
   const next=await api(endpoint+'/'+row.id,'PUT',{title,version:row.version,draft:row.draft});
   await saveInfo(row,{revision:next.version});await reload();
 }
 async function copy(row,title){
   await api(endpoint,'POST',{draft:row.draft,title:title.slice(0,100)});await reload();
 }
 async function handoff(row,index){
   const draft=row.draft;
   const files=draft.blueprint?(await buildPlan(catalog,{...draft.blueprint,agent},prepare)).files:await prepare(draft.configuration,draft.tasks);
   const path='prompts/task-'+(index+1)+'.md';
   const guide=agents[agent];
   const instructions=files.get(guide)??files.get('AGENTS.md');
   const prompt=files.get(path)?.replaceAll('AGENTS.md',guide);
   if(!instructions||!prompt)throw Error('Review the project before generating a prompt.');
   const {inputTokens}=await import('./tokenizer.mjs');
   const formatted=agent==='Cursor'&&!draft.blueprint?'---\nalwaysApply: true\n---\n'+instructions:instructions;
   const packet=new Map([[guide,formatted],[path,prompt]]);
   const tokens=inputTokens(formatted+'\n'+prompt);
   const full=tokens+inputTokens([...files].filter(([p])=>/\.(tsx?|jsx?|mjs|sql|css)$/.test(p)).map(([,v])=>v).join('\n'));
   setPacket({id:row.id,index,packet,prompt,tokens,full,agent});
 }
 const active=items.filter(row=>!info(row).archived);
 const filtered=items.filter(row=>info(row).archived===archive&&[row.title,row.draft.configuration,info(row).collection].join(' ').toLowerCase().includes(query.toLowerCase()));
 if(sort==='Name')filtered.sort((a,b)=>a.title.localeCompare(b.title));
 const act=(title,fn)=> <button disabled={busy} onClick={()=>run(fn)}>{title}</button>;
 const link=(page,title,hash='')=><a href={routeHref(page,null,hash)} onClick={navigate}>{title}</a>;
 if(!user)return <section className="login-panel"><h1 id="dashboard-title">Your dashboard</h1>{mode==='checking'?<p>Checking account...</p>:<SignIn/>}{link('saved','Local workspace')}<Insights/></section>;
 return <section className="architect dashboard">
  <div className="arc-kicker">PERSONAL WORKSPACE</div>
  <h1 id="dashboard-title" tabIndex={-1}>Welcome back{user.name && ', ' + user.name}</h1><Insights/>
  <div className="arc-actions">{link('saved','Save current work')}{link('catalog','Browse starters')}{link('trials','Compare reported usage','#benchmarks')}{act('Refresh',reload)}</div>
  <p role="status">{busy?'Updating workspace...':message}</p>
  {ready&&<>
   <section className="arc-info arc-block"><div className="arc-kicker">LAST UPDATED</div>
   {active.length?<><h2>{active[0].title}</h2>{act('Continue last project',()=>onOpen(active[0].draft))}</>:<><h2>Start with a brief</h2>{link('plan','Plan a project')}</>}
   <p>{active.length} active projects / {stars.items.length} cloud favorites</p></section>
   <h2>My projects</h2>
   <div className="arc-grid"><label>Find a project or collection<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
   <label>Order<select value={sort} onChange={e=>order(e.target.value)}><option>Recent</option><option>Name</option></select></label>
   <label>AI agent<select value={agent} onChange={e=>{choose(e.target.value);setPacket(null)}}>{Object.keys(agents).map(k=><option key={k}>{k}</option>)}</select></label></div>
   <label className="arc-line"><input type="checkbox" checked={archive} onChange={e=>showArchive(e.target.checked)}/> Show archived projects</label>
   {!filtered.length&&<p>No projects in this view.</p>}
   {filtered.map(row=>{
     const meta=info(row),tasks=work(catalog,row.draft),step=meta.completed;
     const resolved=catalog.resolve(row.draft.configuration);
     return <article className="arc-block" key={row.id}>
      <div className="arc-kicker">{meta.collection||'Personal'} / v{row.version} / {new Date(row.updatedAt).toLocaleString()}</div>
      <h3>{row.title}</h3><p>{resolved.template.name} / {row.draft.configuration}</p>
      {!!tasks.length&&<progress aria-label={'Task progress for '+row.title} max={tasks.length} value={step}/>}
      <p>{step} of {tasks.length} tasks marked done {tasks[step]?' / Next: '+tasks[step].text:''}</p>
      <div className="arc-actions">
       {act('Open project',()=>onOpen(row.draft))}
       {tasks[step]&&act('Continue with AI',()=>handoff(row,step))}
       {tasks[step]&&act('Mark next task done',()=>saveInfo(row,{completed:step+1}))}
       {step>0&&act('Undo completion',()=>saveInfo(row,{completed:step-1}))}
      </div>
      {packet?.id===row.id&&<div className="handoff-result"><strong>{packet.agent} / Task {packet.index+1}</strong>
        <p>{packet.tokens} estimated tokens / {Math.round(100*(1-packet.tokens/packet.full))}% less supplied input than including all project source. Actual agent usage varies.</p>
        <FirstTask key={packet.agent+packet.index} guide={agents[packet.agent]} path={'prompts/task-'+(packet.index+1)+'.md'}/>
        <pre>{packet.prompt}</pre>{act('Download focused handoff',()=>downloadArchive(archiveProject(packet.packet),'handoff.zip'))}</div>}
      <details><summary>Manage project and history</summary>
       <div className="arc-actions">
       {act('Rename',()=>rename(row))}
       {act('Duplicate',()=>copy(row,'Copy of '+row.title))}
       {act('Move to collection',()=>{const value=prompt('Collection name, up to 50 characters',meta.collection);if(value!==null)return saveInfo(row,{collection:value.trim()})})}
       {act(archive?'Unarchive':'Archive',()=>saveInfo(row,{archived:!archive}))}
       {act('Download backup',()=>downloadArchive(JSON.stringify(row,null,2),'project.json','application/json'))}
       {act('Show versions',async()=>versions({id:row.id,...await api(endpoint+'/'+row.id+'/versions')}))}
       {act('Delete permanently',async()=>{if(confirm('Delete this project and all versions?')){await api(endpoint+'/'+row.id,'DELETE');await reload()}})}
       </div>
       {tasks.map((task,i)=><p key={i}>{i+1}. {task.text} {i<=step&&act('Rebuild handoff',()=>handoff(row,i))}</p>)}
       {history?.id===row.id&&history.versions.map(v=><p key={v.version}>{v.title} / v{v.version} {v.version!==row.version&&act('Restore v'+v.version,async()=>{
        await api(endpoint+'/'+row.id+'/restore','POST',{version:row.version,restoreVersion:v.version});await reload()
       })}</p>)}
      </details>
     </article>
   })}
   <section className="arc-block" id="favorites"><h2>Favorites</h2>
    <p>Device / {favorites().join(', ')||'None'}</p>
    <p>Cloud / {stars.items.join(', ')||'None'}</p>
    {stars.items.map(id=><div className="arc-actions" key={id}><a href={routeHref('starter',{id})} onClick={navigate}>{idToStarter.get(id)?.name||id}</a>
      {act('Remove from cloud',async()=>saveStars(await api('v1/favorites','PUT',{version:stars.version,items:stars.items.filter(s=>s!==id)})))}</div>)}
    {act('Merge both lists',async()=>{
      const merged=[...new Set([...localStars,...stars.items])];
      const saved=await api('v1/favorites','PUT',{version:stars.version,items:merged});
      saveStars(saved);localStorage.setItem('starter-favorites',JSON.stringify([...new Set([...favorites().filter(id=>!idToStarter.has(id)),...merged])]));window.dispatchEvent(new Event('favorites-updated'));
    })}
   </section>
   <section className="arc-block"><h2>Local versions</h2>
    <p>Compare these with your cloud projects above. Each upload creates a separate copy, including the brief and tasks.</p>
    {act('Review local versions',async()=>{const rows=await transaction();loadLocal(rows);if(!rows.length)say('No local versions found.')})}
    {local.map(row=><div key={row.id}><p>{row.title} / {row.draft.configuration} / {new Date(row.saved).toLocaleString()}</p>
      {act('Upload as separate project',()=>copy(row,row.title))}</div>)}
   </section>
   <h2>More to explore</h2>
   <div className="arc-actions">{catalog.templates.filter(t=>!active.some(r=>catalog.resolve(r.draft.configuration).template.id===t.id)&&(!active.length||t.discovery?.genre===catalog.resolve(active[0].draft.configuration).template.discovery?.genre)).slice(0,3).map(t=><a key={t.id} href={routeHref('starter',{id:t.id})} onClick={navigate}>{t.name}</a>)}</div>
  </>}
 </section>
}
