import {Discussion,Alerts,Solutions} from './discussion.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {workspaceRequest as api,useIdentity} from './session';
import {routeHref} from './routes.mjs';
import {technologies} from '../community/stack.mjs';
import {StackMarks} from './stack-marks';
import {kits} from '../kits/catalog.mjs';
import {fit} from './fit.mjs';
import {parseProjectBrief,recommendProject} from '../catalog/recommend-project.mjs';
import './showcase.css';

const endpoint='v1/community/posts';
const link=params=>routeHref('community',params);
const labels=['Story','Technology','Cover & links','Preview','Review'];
const empty={name:'',title:'',tagline:'',domain:'',description:'',problem:'',features:'',stage:'Prototype',stack:[],demo:'',source:''};
const fields=[['name','Public creator name',50],['title','Project title',90],['tagline','Tagline',140],['domain','Category',50],['problem','Problem solved',600],['description','Project story',2000],['features','Features (one per line)',1000]];
function stack(d){return Array.isArray(d.stack)?d.stack.join(' / '):d.stack}
function Image({data:d,src}){
 const [failed,set]=useState(false);
 return src&&!failed?<img className="post-cover" alt={d.title+' project preview'} src={src} loading="lazy" referrerPolicy="no-referrer" onError={()=>set(true)}/>:
 <div className="post-cover generated"><small>{d.domain||'Starter Kits'}</small><strong>{d.title||'Your project'}</strong><StackMarks compact stack={stack(d)||'Prototype'}/></div>
}
function Revisions({prior,data}){
 if(!prior)return null;
 const old=JSON.parse(prior);
 return <details><summary>Compare with published version</summary>{Object.keys(data).filter(k=>JSON.stringify(data[k])!==JSON.stringify(old[k])).map(k=>
  <p key={k}>{k} · {String(old[k]||'Empty')} → {String(data[k]||'Empty')}</p>)}</details>
}
function Story({d}){
 return <><h3>{d.title}</h3><p>{d.tagline}</p><StackMarks stack={stack(d)}/>
 {d.problem&&<><h4>Problem solved</h4><p>{d.problem}</p></>}<p>{d.description}</p>
 {d.difficulty&&<p>Setup difficulty · {d.difficulty}</p>}
 {d.limitations&&<p>Known limitations · {d.limitations}</p>}
 {d.compatibility&&<p>Compatibility · {d.compatibility}</p>}
 {d.release&&<p>Release notes · {d.release}</p>}
 {d.features&&<><h4>Features</h4><p>{d.features}</p></>}
 <div className="post-actions">{d.demo&&<a href={d.demo} target="_blank" rel="noopener noreferrer">Visit live demo ↗</a>}
 {d.source&&<a href={d.source} target="_blank" rel="noopener noreferrer">GitHub repository ↗</a>}</div></>
}
// Keep only the opaque VP8 frame. Chrome may include an ICC profile in VP8X.
function frameOnly(url){
 if(!url.startsWith('data:image/webp;base64,'))return '';
 const bytes=Uint8Array.from(atob(url.split(',')[1]),ch=>ch.charCodeAt(0));
 const dv=new DataView(bytes.buffer);
 for(let offset=12;offset+8<=bytes.length;){
  const size=dv.getUint32(offset+4,true),end=offset+8+size+(size%2);
  if(end>bytes.length)return '';
  if(dv.getUint32(offset)===0x56503820){
   const result=new Uint8Array(12+end-offset);
   if(result.length>98304)return '';
   result.set(bytes.slice(0,12));result.set(bytes.slice(offset,end),12);
   new DataView(result.buffer).setUint32(4,result.length-8,true);
   return btoa(Array.from(result,b=>String.fromCharCode(b)).join(''));
  }
  offset=end;
 }
 return '';
}
function Composer({initial,busy,send,cancel}){
 const [d,set]=useState(initial?.data||empty),[step,go]=useState(0),[cover,picture]=useState(initial?.cover||'');
 const [photo,choose]=useState(null),[pos,move]=useState(50),[rights,agree]=useState(false);
 const [query,search]=useState(''),[warning,warn]=useState(''),[loading,load]=useState(false),[small,resize]=useState(false);
 const heading=useRef(null);
 useEffect(()=>()=>photo?.close(),[photo]);
 useEffect(()=>{heading.current?.focus()},[step]);
 useEffect(()=>{
  if(!photo)return;
  const canvas=document.createElement('canvas');canvas.width=800;canvas.height=450;
  const ctx=canvas.getContext('2d',{alpha:false}),scale=Math.max(800/photo.width,450/photo.height);
  ctx.drawImage(photo,(800-photo.width*scale)*pos/100,(450-photo.height*scale)*pos/100,photo.width*scale,photo.height*scale);
  for(const q of [.86,.7,.5,.35,.2]){
   const url=canvas.toDataURL('image/webp',q);
   const frame=frameOnly(url);
   if(frame){picture(frame);warn('');return}
  }
  picture('');warn('Choose a simpler image or use a generated cover.');
 },[photo,pos]);
 async function pick(file){
  if(!file)return;
  load(true);warn('');
  try{
   if(file.size>5*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error();
   const img=await createImageBitmap(file);
   if(img.width*img.height>24000000){img.close();throw Error()}
   choose(img);move(50);
  }catch{warn('Choose a PNG, JPEG or WebP under 5 MiB and 24 megapixels.')}
  finally{load(false)}
 }
 const change=(key,value)=>{set({...d,[key]:value});agree(false)};
 const input=([key,label,max])=>{
  const Tag=max>500?'textarea':'input';
  return <label key={key}>{label}<Tag maxLength={max} value={d[key]??''} onChange={e=>change(key,e.target.value)} /></label>
 };
 const save=action=>send(action,{id:initial?.id,version:initial?.version,data:d,cover,rights});
 const valid=[fields.every(([key])=>d[key].trim()),d.stack.length>0,
  (d.source||d.demo)&&(!d.source||/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/.test(d.source))&&(!d.demo||/^https:\/\//.test(d.demo))&&!warning,true,rights];
 return <section className="post-editor">
 <small>Step {step+1} / 5</small><h3 tabIndex={-1} ref={heading}>{labels[step]}</h3>
 <fieldset disabled={busy||loading}>
 {step===0&&<><Revisions prior={initial?.prior} data={d}/>{fields.map(input)}
 {input(['limitations','Known limitations (optional)',400])}
 <label>Setup difficulty<select value={d.difficulty??''} onChange={e=>change('difficulty',e.target.value||undefined)}><option value="">Unspecified</option>{['Basic','Intermediate','Advanced'].map(x=><option key={x}>{x}</option>)}</select></label>{input(['release','Release notes (optional)',500])}{input(['compatibility','Compatible versions and checks run (optional)',300])}<label>Project status<select value={d.stage} onChange={e=>change('stage',e.target.value)}>{['Prototype','Beta','Released'].map(s=><option key={s}>{s}</option>)}</select></label></>}
 {step===1&&<><label>Search technology<input value={query} onChange={e=>search(e.target.value)}/></label><p>Choose up to 12 · {d.stack.length} selected</p>
 <div className="post-actions">{technologies.filter(s=>s.toLowerCase().includes(query.toLowerCase())).map(s=><button key={s} type="button" aria-pressed={d.stack.includes(s)} disabled={d.stack.length===12&&!d.stack.includes(s)}
 onClick={()=>change('stack',d.stack.includes(s)?d.stack.filter(x=>x!==s):[...d.stack,s])}><StackMarks stack={s}/></button>)}</div></>}
 {step===2&&<><p>Include a live demo or public GitHub repository. Use HTTPS links.</p>
 {input(['demo','Live demo URL',500])}{input(['source','GitHub repository URL',180])}
 <label>Upload cover (optional, PNG, JPEG or WebP up to 5 MiB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>pick(e.target.files[0])}/></label>
 {photo&&<label>Crop position<input type="range" value={pos} onChange={e=>move(+e.target.value)}/></label>}
 <button onClick={()=>{choose(null);picture('');warn('')}}>Use generated cover</button>
 {warning&&<p role="alert">{warning}</p>}</>}
 {step===3&&<button onClick={()=>resize(!small)}>Preview {small?'desktop':'mobile'}</button>}
 {step>=2&&<div style={{maxWidth:step===3&&small?360:730}}><Image key={cover.slice(-32)} src={cover&&'data:image/webp;base64,'+cover} data={d}/>
 {step>=3&&<><small>{d.name} · {d.stage} · {d.domain}</small><Story d={d}/></>}</div>}
 {step===4&&<><p>A maintainer will review this public story and its links. Keep private information out of the post.</p>
 <label><input type="checkbox" checked={rights} onChange={e=>agree(e.target.checked)}/> I have permission to share this project and cover.</label></>}
 <div className="post-actions">
 {step>0&&<button onClick={()=>go(step-1)}>Back</button>}
 <button disabled={!d.title.trim()} onClick={()=>save('draft')}>Save draft</button>
 <button onClick={cancel}>Cancel</button>
 <button className="primary" disabled={!valid[step]} onClick={()=>step===4?save('submit'):go(step+1)}>{step===4?'Submit story for review':'Next · '+labels[step+1]}</button></div>
 </fieldset></section>
}

function Similar({data,catalog,start}){
 const [wanted,choose]=useState([]),[extra,write]=useState(''),[result,show]=useState(null);
 const features=[...new Set((data.features||data.description).split(/[\n;]+/).map(s=>s.trim()).filter(Boolean))].slice(0,12);
 const brief=[...wanted,extra.trim()].filter(Boolean).join('\n');
 function match(){
  const {requirements,setup}=parseProjectBrief(brief);
  const suggested=recommendProject(catalog,requirements,setup).suggestions;
  const matches=[...catalog.templates,...kits].map(item=>{
   const rec=suggested.find(s=>s.template.id===item.id);
   const rank=fit(brief,item);
   return {item,rec,...rank,score:rank.score+(rec?12:0)};
  }).filter(r=>r.allowed&&r.score).sort((a,b)=>b.score-a.score).slice(0,3);
  show(matches);
 }
 return <details className="post-editor"><summary>Build something similar</summary>
 <p>Choose the ideas you want. Related terms indicate possible matches. Confirm support in the starter before describing one remaining change. Check the wording before using suggestions from another person. No repository is imported.</p>
 {features.map(f=><label key={f}><input type="checkbox" checked={wanted.includes(f)} onChange={e=>{choose(e.target.checked?[...wanted,f]:wanted.filter(v=>v!==f));show(null)}}/> {f}</label>)}
 <label>Your requirements<textarea maxLength={700} value={extra} onChange={e=>{write(e.target.value);show(null)}}/></label>
 <button disabled={!brief||brief.length>1500} onClick={match}>Find matching starters</button>
 {brief.length>1500&&<p>Shorten your brief to 1,500 characters.</p>}
 {result?.length===0&&<p>No compatible match. Try changing your stack or describing the workflow.</p>}
 {result?.map(({item,rec,hits,gaps})=><NextTask key={item.id} {...{item,rec,hits,gaps,brief,start}}/>)}
 </details>
}
function NextTask({item,rec,hits,gaps,brief,start}){
 const [task,set]=useState(''),[check,verify]=useState('');
 return <section><h4>{item.name}</h4><p>{item.description||item.summary||item.workflow}</p>
 <p>{item.runtime?item.sample:rec?.configuration?.modules&&Object.values(rec.configuration.modules).map(m=>m.split('@')[0]).join(' · ')}</p>
 <small>{item.runtime||rec?.configuration.id||item.defaultConfiguration} · Related terms {hits.join(', ')||'from your brief'}</small>
 {gaps.length>0&&<p>Check for missing support for {gaps.join(', ')}.</p>}
 <label>One remaining change to include in the ZIP<textarea maxLength={400} value={task} onChange={e=>set(e.target.value)}/></label>
 <label>Acceptance check<input maxLength={250} value={check} onChange={e=>verify(e.target.value)}/></label>
 <button disabled={!task.trim()||!check.trim()} onClick={()=>start(item,brief,task.trim(),rec?.configuration.id,check.trim())}>Review in {item.name}</button></section>
}
function PublicPost({row,user,send,busy,detail,catalog,start}){
 const {id,kind,handle,data:d}=row;
 const href=link({post:id}),repo=d.repo?'https://github.com/'+d.repo:d.source;
 const image=kind==='archive'?'/api/v1/community/templates/'+id.slice(4)+'/'+row.revision+'/1':
 kind==='repository'?'https://raw.githubusercontent.com/'+d.repo+'/'+row.revision+'/'+d.screenshot:
 row.image?'/api/v1/community/posts?feed=cover&post='+id+'&v='+row.revision:'';
 const [notice,say]=useState('');
 async function share(){
  try{
   if(navigator.share)await navigator.share({title:d.title,url:href});
   else{await navigator.clipboard.writeText(href);say('Link copied')}
  }catch(e){if(e.name!=='AbortError')say(href)}
 }
 async function download(){
  try{
   const r=await api('v1/community/repositories?view=download&id='+id.slice(5),'POST',{});
   location.assign(r.url);
  }catch(e){say(e.message)}
 }
 return <article className="post-card">
 <a href={href} aria-label={'View '+d.title}><Image data={d} src={image}/></a>
 <div className="post-body">
 <small>{kind==='showcase'?d.stage+' · Showcase':'Reviewed starter'} · {d.domain} · {new Date(row.stamp).toLocaleDateString()}</small>
 <p><a href={link({profile:handle})}>{d.name}</a> · {row.followers} followers</p>
 {detail?<Story d={d}/>:<><h3><a href={href}>{d.title}</a></h3><p>{d.tagline||d.description}</p><StackMarks stack={stack(d)}/></>}
 <div className="post-actions">
 {user?<>{!!row.mine&&<small>★ {row.stars} stars</small>}{!row.mine&&<button disabled={busy} aria-pressed={!!row.starred} onClick={()=>send('star',{id,active:!row.starred})}>★ {row.starred?'Unstar':'Star'} · {row.stars}</button>}
 <button disabled={busy} aria-pressed={!!row.saved} onClick={()=>send('save',{id,active:!row.saved})}>{row.saved?'Unsave':'Save privately'}</button>
 {!!row.saved&&<button disabled={busy} onClick={()=>{
  const collection=prompt('Private collection name, up to 40 characters. Leave blank to remove the label.',row.collection||'');
  if(collection!==null)send('save',{id,active:true,collection});
 }}>Collection · {row.collection||'Unsorted'}</button>}
 {!row.mine&&<button disabled={busy} aria-pressed={!!row.following} onClick={()=>send('follow',{id,active:!row.following})}>{row.following?'Unfollow':'Follow'}</button>}</>:
 <a href={routeHref('login')}>★ {row.stars} · Log in to interact</a>}
 <button onClick={share}>Share</button>
 {repo&&<a href={repo} target="_blank" rel="noopener noreferrer">Star on GitHub ↗</a>}
 {kind==='archive'&&<a href={link({template:id.slice(4)})}>Open starter & ZIP</a>}
 {kind==='repository'&&<button onClick={download}>Request GitHub ZIP</button>}
 </div>
 {notice&&<p role="status">{notice}</p>}
 {detail&&d.repo&&<><a href={repo+'/tree/'+row.revision}>Reviewed source</a><pre>{[d.install,d.check,d.handoff].join('\n')}</pre></>}
 {detail&&<Discussion target={id} config={String(row.revision)}/> }
 {detail&&<Similar {...{catalog,start,data:d}}/>}
 {detail&&user&&!row.mine&&<details><summary>Report project</summary><form onSubmit={e=>{e.preventDefault();send('report',{id,note:e.currentTarget.reason.value})}}>
 <label>Reason<textarea name="reason" required maxLength={500}/></label><button disabled={busy}>Send report</button></form></details>}
 </div></article>
}
function Managed({row,queue,edit,busy,send}){
 const [note,set]=useState('');
 const {id,version,state,live,suspended}=row;
 const action=(key,title)=> <button disabled={busy||queue&&!note.trim()} onClick={()=>{
  if(key!=='delete'||confirm('Delete this story, including all its versions?'))send(key,{id,version,note});
 }}>{title}</button>;
 return <article className="post-card"><div className="post-body">
 <small>Revision {version} · {state} {suspended?'· suspended':''}</small>
 <Image key={row.version} data={row.data} src={row.cover&&'data:image/webp;base64,'+row.cover}/>
 <Story d={row.data}/><Revisions prior={row.prior} data={row.data}/>
 {queue&&!row.mine&&live===version&&!suspended&&<details><summary>Record independent workflow test</summary>
 <p>Use the review note below for public OS, runtime and test name only. No private logs.</p>
 {['passed','failed'].map(outcome=><button key={outcome} disabled={busy||!note.trim()||note.length>120} onClick={()=>send('verifyWorkflow',{id,version,outcome,note})}>Workflow {outcome}</button>)}</details>}{row.note&&<p>Last decision · {row.note}</p>}
 {live&&!suspended&&<a href={link({post:id})}>View published version</a>}
 {queue&&!row.mine&&<label>Review note<textarea value={note} maxLength={500} onChange={e=>set(e.target.value)}/></label>}
 <div className="post-actions">{queue?row.mine?'A different reviewer must decide.':<>
 {state==='pending'&&!suspended&&<>{action('approve','Approve story')}{action('changes','Request changes')}{action('reject','Reject')}</>}
 {!!live&&(suspended?action('restore','Restore'):action('suspend','Suspend'))}</>:<>
 {!suspended&&(state==='pending'?action('withdraw','Withdraw'):<button onClick={()=>edit(row)}>Edit story</button>)}
 {!!live&&!suspended&&action('unpublish','Unpublish')}{action('delete','Delete story')}</>}</div></div></article>
}
export default function Showcase({catalog,start,upload}){
 const {user}=useIdentity();
 const params=new URLSearchParams(location.search),post=params.get('post'),profile=params.get('profile');
 const [feed,tab]=useState(params.has('stories')&&user?'mine':'discover'),[page,go]=useState(0),[options,filter]=useState({});
 const [result,set]=useState(null),[revision,refresh]=useState(0),[editing,edit]=useState(null),[busy,lock]=useState(false),[msg,say]=useState('');
 const [sharing,toggle]=useState(false),[failed,fail]=useState(false);
 const activity=params.has('activity'),solutions=params.has('solutions');
 const management=['mine','queue','flags'].includes(feed);
 useEffect(()=>{
  let active=true;
  fail(false);
  if(activity||solutions)return;
  const query=new URLSearchParams({feed,page,...(!management&&Object.fromEntries(Object.entries(options).filter(([,v])=>v!==undefined))),...(post&&{post}),...(profile&&{profile})});
  api(endpoint+'?'+query).then(data=>{if(active)set(data)}).catch(()=>{if(active){fail(true);set(null)}});
  return ()=>{active=false};
 },[feed,page,options,revision,post,profile,management,activity,solutions]);
 function change(f){filter({});tab(f);go(0);set(null);refresh(v=>v+1);edit(null);toggle(false);say('')}
 async function send(action,body){
  if(busy)return;
  lock(true);say('');
  try{
   await api(endpoint,'POST',{action,...body});
   if(['draft','submit'].includes(action))change('mine');
   say(({submit:'Sent for review.',draft:'Draft saved.',report:'Report sent to reviewers.'})[action]||'Updated.');
   refresh(v=>v+1);
  }catch(e){say(e.message)}finally{lock(false)}
 }
 if(activity)return user?<Alerts key={user.id} full/>:<a href={routeHref('login')}>Sign in to see your activity</a>;
 if(solutions)return <Solutions key={user?.id||'guest'}/>;
 return <section className="social" aria-label="Project feed">
 {!post&&!profile&&<a className="solution-link" href={link({solutions:1})}>Browse setup solutions →</a>}
 <div className="post-heading"><div><small>COMMUNITY / PROJECTS</small><h2>{post?'Project details':profile?(result?.rows[0]?.data.name||'Creator')+' · Projects':'Explore what people build'}</h2></div>
 {(post||profile)?<a href={link({})}>Back to projects</a>:result&&<button className="primary" disabled={busy||!!editing} onClick={()=>toggle(!sharing)}>Share your project</button>}</div>
 {sharing&&<div className="post-actions">
 {!user?<a href={routeHref('login')}>Log in to share a project</a>:result?.canPost?<button onClick={()=>{edit({});toggle(false)}}>Create showcase</button>:<p>Verify your email to publish.</p>}
 <a href="#repository-studio">Submit a reusable GitHub starter</a>
 {upload&&<a href="#upload-studio">Submit a packaged starter</a>}</div>}
 {editing&&<Composer initial={editing} cancel={()=>{if(confirm('Discard unsaved story changes?'))edit(null)}} {...{busy,send}}/>}
 {!post&&!profile&&!editing&&result&&<div className="post-actions">{Object.entries({discover:'Discover',trending:'Trending',latest:'Latest',...user&&{following:'Following',saved:'Saved',mine:'My stories'},...result?.reviewer&&{queue:'Review stories',flags:'Reports'}}).map(([id,name])=>
 <button key={id} disabled={busy} aria-pressed={id===feed} onClick={()=>change(id)}>{name}</button>)}</div>}
 {result?.stats&&feed==='mine'&&!editing&&<section className="insights">
 <h3>Creator dashboard</h3><a href={link({profile:result.stats.handle})}>Public portfolio</a>
 <p>{result.stats.published} published · {result.stats.stars} stars · {result.stats.followers} followers · {result.stats.questions} unanswered setup questions</p>
 <small>Open a published project to respond. Updates go through review before replacing the live revision.</small></section>}
 {feed==='saved'&&<label>Private collection<select value={options.collection||''} onChange={e=>{go(0);filter({...options,collection:e.target.value||undefined})}}><option value="">All collections</option>
 {result?.collections?.map(c=><option key={c}>{c}</option>)}</select></label>}
 {post&&result?.rows.length>0&&<p>Unresolved setup questions · {result.unresolved} · {result.evidence?'Workflow '+result.evidence.outcome+' · '+result.evidence.environment+' · '+new Date(result.evidence.stamp).toLocaleDateString():'No independent showcase check recorded'} · <a href={link({solutions:1})}>Find solutions</a></p>}
 {post&&!!result?.approvals?.length&&<details><summary>Publication history</summary>
 <p>Maintainer approval records. Compatibility is reported by the creator.</p>
 {result.approvals.map(a=><p key={a.stamp}>Revision {a.version} approved · {new Date(a.stamp).toLocaleString()}</p>)}</details>}
 {!post&&!management&&!editing&&!failed&&<form className="post-actions" onSubmit={e=>{e.preventDefault();go(0);filter({...options,...Object.fromEntries(new FormData(e.currentTarget))});set(null)}}>
 <input aria-label="Search projects" placeholder="Search projects" name="q" maxLength={80} defaultValue={options.q}/>
 <select aria-label="Project technology" name="tech" defaultValue={options.tech}><option value="">All technologies</option>{technologies.map(t=><option key={t}>{t}</option>)}</select>
 <select aria-label="Project type" name="kind" defaultValue={options.kind}><option value="">All projects</option><option value="showcase">Showcases</option><option value="starter">Starters</option></select><button>Search</button></form>}
 <div role="status">{msg}</div>
 {failed?<p>The project feed is unavailable here. <button onClick={()=>refresh(v=>v+1)}>Try again</button></p>:!result?<p>Loading projects…</p>:!editing&&<>
 {!result.rows.length&&<p>{post?'This project is unavailable.':feed==='following'?'Follow creators to see their projects here.':feed==='saved'?'Save a project to see it here.':'No projects in this view yet.'}</p>}
 <div className={post?'post-detail':'post-grid'}>{result.rows.map((row,i)=>feed==='flags'?<article key={i} className="post-card post-body"><a href={link({post:row.id})}>Inspect reported project</a><small> · {row.id.startsWith('repo-')?'Use Review repositories for takedowns.':row.id.startsWith('zip-')?'Use the template admin queue for takedowns.':'Use Review stories for suspension.'}</small><p>{row.reason}</p><button onClick={()=>send('resolve',{id:row.id})}>Resolve reports for project</button></article>:
 management?<Managed key={row.id+row.version+row.state} {...{row,edit,send,busy}} queue={feed==='queue'}/>:
 <PublicPost key={row.id} {...{row,user,busy,send,catalog,start}} detail={!!post}/>)}</div>
 <div className="post-actions">{page>0&&<button onClick={()=>go(page-1)}>Previous projects</button>}{result.more&&<button onClick={()=>go(page+1)}>More projects</button>}</div>
 </>}
 {!post&&!profile&&feed==='discover'&&!editing&&!Object.values(options).some(Boolean)&&page===0&&<><h3>Platform examples</h3><div className="example-grid">
 {kits.filter(k=>['stocksignal','quizforge','jobqueue','invoiceflow'].includes(k.id)).map(k=><a key={k.id} href={routeHref('starter',{id:k.id})}><Image data={{title:k.name,stack:k.stack,domain:k.domain}}/></a>)}</div></>}
 </section>
}
