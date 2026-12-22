import CommunityCard from './community-card.jsx';
import React,{useEffect,useState} from 'react';
import {workspaceRequest as api,useIdentity} from './session';
import {routeHref} from './routes.mjs';
import {SignIn} from './login';
import './plan.css';

const endpoint='v1/community/repositories?';
const sample={title:'Campus calendar',domain:'Education',stack:'React, SQLite',license:'MIT',description:'Plan campus events',features:'Shared calendar',screenshot:'docs/preview.png',install:'npm ci',check:'npm test',handoff:'Start with AGENTS.md'};
const statuses={pending:'In review',published:'Published',withdrawn:'Withdrawn',rejected:'Rejected',changes_requested:'Changes requested',suspended:'Suspended'};
function RepoBookmark({row}){
 const key='saved-repository:'+row.id;
 const [sha,save]=useState(()=>{try{return localStorage.getItem(key)}catch{return null}});
 const [error,warn]=useState('');
 const updated=sha&&sha!==row.sha;
 function change(value){
  try{
   if(value)localStorage.setItem(key,value);
   else localStorage.removeItem(key);
   save(value);warn('');
  }catch{warn('Bookmarks are unavailable in this browser.')}
 }
 return <>
  {updated&&<p>A new commit has been published. Compare changes before replacing your project.</p>}
  <button className="secondary" onClick={()=>change(sha&&!updated?null:row.sha)}>{updated?'Bookmark new commit':sha?'Remove repository bookmark':'Bookmark repository'}</button>
  {error&&<p role="status">{error}</p>}
 </>;
}

export default function Repositories({showSignIn=true}){
 const {user,mode,demo,providers}=useIdentity();
 const [github,connected]=useState(null);
 useEffect(()=>{
   let live=true;
   connected(null);
   if(user&&!demo)api('auth/list-accounts').then(rows=>{
     if(live)connected(user.emailVerified && rows.some(a=>a.providerId==='github'));
   }).catch(()=>{if(live)connected(false)});
   return ()=>{live=false};
 },[user,demo]);
 const canSubmit=user&&(demo||github);
 const params=new URLSearchParams(location.search);
 const author=params.get('author');
 const [view,select]=useState(user&&params.has('mine')?'mine':'public');
 const [offset,page]=useState(0),[data,set]=useState(),[msg,say]=useState(''),[edit,revise]=useState(null),[busy,lock]=useState(false);
 const [revision,reload]=useState(0);
 useEffect(()=>{revise(null);say('');},[user?.id]);
 useEffect(()=>{
   let live=true;
   set(null);
   api(endpoint+new URLSearchParams({view,offset,...(author&&view==='public'?{author}:{})})).then(r=>{if(live)set(r)}).catch(()=>{if(live)set(false)});
   return ()=>{live=false};
 },[view,offset,revision,author,user?.id]);
 function change(next){revise(null);page(0);select(next);say('')}
 async function post(action,body,id){
  lock(true);say('');
  try{
   const result=await api(endpoint+new URLSearchParams({view:action,...(id?{id}:{})}),'POST',body);
   if(result.url){location.assign(result.url);return}
   if(action==='submit')change('mine');
   say(action==='submit'?'Sent for review.':'Decision recorded.');reload(n=>n+1);
  }catch(e){say(e.message)}finally{lock(false)}
 }
 if(data===false)return <p>Public repository submissions are unavailable on this copy.</p>;
 if(!data)return <p role="status">Checking repository listings...</p>;
 const published=data.entries.filter(r=>r.status==='published');
 return <section className="architect community-repositories">
 <header className="community-repo-heading">
 <div>
 <h2>{author&&view==='public'?'Creator portfolio':'Community repositories'}</h2>
 <p>{author && view==='public' ? 'Published projects from this creator.' : 'Explore reviewed GitHub projects or submit your own.'}</p>
 </div>
 <div className="arc-actions">
 {author?<a href={routeHref('community')}>All repositories</a>:user&&<button aria-pressed={view==='public'} onClick={()=>change('public')}>Published</button>}
 {user&&<><button onClick={()=>change('mine')}>My templates</button>
 {canSubmit&&<button onClick={()=>{change('mine');revise({})}}>Submit repository</button>}</>}
 {data.reviewer&&<button onClick={()=>change('queue')}>Review repositories</button>}
 </div>
 {showSignIn&&!user&&mode!=='checking'&&<details className="community-repo-signin"><summary>Sign in to submit your work</summary><SignIn/></details>}
 </header>
 {user&&!demo&&github===false&&<p>Submitting your work requires GitHub with the same verified email. {providers.includes('github')?<a href={routeHref('login')}>Connect GitHub in Account settings</a>:'GitHub connections are unavailable here.'}</p>}
 {canSubmit&&edit&&<form className="arc-block" key={edit.id||'new'} onSubmit={e=>{
   e.preventDefault();const fields=Object.fromEntries(new FormData(e.currentTarget));
   post('submit',{...fields,rights:true,revision:edit.revision},edit.id);
 }}>
 <h3>{edit.id?'Update '+edit.data.title:'Submit a public GitHub commit'}</h3>
 {(edit.liveSha||edit.status==='published')&&<p>The current version stays available while an admin reviews your new commit.</p>}
 <p>Include README.md, AGENTS.md, an MIT license, a screenshot and starter-kit.json. Run your tests in GitHub Actions for the submitted commit. Remove credentials before publishing.</p>
 <details><summary>Example starter-kit.json</summary><pre>{JSON.stringify(sample,null,2)}</pre><p>Optionally include an HTTPS demo URL in the demo field.</p></details>
 <label>GitHub URL<input type="url" name="repository" required defaultValue={edit.repo?'https://github.com/'+edit.repo:''} readOnly={!!edit.repo}/></label>
 <label>Full commit SHA<input autoFocus={!!edit.id} name="sha" pattern="[a-f0-9]{40}" required/></label>
 <label className="arc-line"><input type="checkbox" required/>I have rights to submit this code and publish the listed information.</label>
 <button disabled={busy}>Submit for review</button>
 <button type="button" disabled={busy} onClick={()=>revise(null)}>Cancel</button>
 </form>}
 {msg&&<p role="status">{msg}</p>}
 {view==='public'&&published.length>0&&<p className="community-meta">{published.length} published on this page · {published.reduce((s,r)=>s+r.requests,0)} ZIP requests</p>}
 {view==='mine'&&!edit&&<section className="health-guide">
   <h3>Repository maintenance</h3>
   <p>On this page · {data.entries.filter(r=>r.status==='published'||r.liveSha).length} live · {data.entries.filter(r=>r.status==='pending').length} pending · {data.entries.filter(r=>r.status==='changes_requested').length} need changes</p>
   <p>Retest the exact commit in GitHub Actions before submitting an update. Your approved commit stays available during review.</p>
 </section>}
 {!data.entries.length&&!edit&&<p className="community-repo-empty">{view==='public'?'No repositories published yet.':view==='queue'?'The review queue is empty.':'Your submitted repositories will appear here.'}</p>}
 <div className={view==='public'?'catalog-gallery-grid':undefined}>
 {data.entries.map(row=>{
  const git='https://github.com/'+row.repo;
  if(view==='public'){
    const source=git+'/tree/'+row.sha;
    const image='https://raw.githubusercontent.com/'+row.repo+'/'+row.sha+'/'+row.data.screenshot.split('/').map(encodeURIComponent).join('/');
    return <CommunityCard key={row.id} title={row.data.title} image={image} href={source}
      meta={[row.featured && 'Featured',row.data.domain,row.data.stack,'MIT'].filter(Boolean).join(' · ')}>
      <p>{row.data.description}</p>
      <p>Community review · Commit {row.sha.slice(0,8)}</p>
      <RepoBookmark row={row}/>
      <a href={git} rel="noreferrer">Star on GitHub</a>
      <a href={routeHref('community',{author:row.creator})}>Creator portfolio</a>
      <button className="secondary" disabled={busy} onClick={()=>post('download',{},row.id)}>Request GitHub ZIP</button>
      <details><summary>Setup and handoff</summary><p>{row.data.features}</p>
        <pre>{[row.data.install,row.data.check,row.data.handoff].join('\n')}</pre>
        <a href={git+'/blob/'+row.sha+'/'+row.data.screenshot} rel="noreferrer">Full screenshot</a>
        {row.data.demo&&<a href={row.data.demo} rel="noreferrer">External demo</a>}
      </details>
    </CommunityCard>;
  }
  const decide=(action,more={})=>{
    const note=prompt('Decision note for the creator');
    if(note?.trim())post('decision',{action,revision:row.revision,note,...(row.liveSha?{updateSha:row.sha}:{}),...more},row.id);
  };
  return <article className="arc-block" key={row.id}>
    <div className="arc-kicker">{row.featured?'Featured / ':''}{statuses[row.status]} / {row.data.domain} / {row.requests} ZIP requests</div>
    <h3>{row.data.title}</h3><p>{row.data.description}</p>
    {view==='mine'&&<p>Revision {row.revision} · {row.status==='changes_requested'?'Address review notes and rerun tests':row.status==='pending'?'Awaiting maintainer review':statuses[row.status]} {row.updated&&' · '+new Date(row.updated).toLocaleDateString()}</p>}
    {row.liveSha&&<p>Proposed update to <a href={git+'/tree/'+row.liveSha}>published commit {row.liveSha.slice(0,8)}</a></p>}
    <p>{row.data.stack} / MIT / {row.data.features}</p>
    <div className="arc-actions">
    <a href={git} rel="noreferrer">Star on GitHub</a>
    <a href={git+'/tree/'+row.sha} rel="noreferrer">{row.repo} @ {row.sha.slice(0,8)}</a>
    <a href={git+'/blob/'+row.sha+'/'+row.data.screenshot} rel="noreferrer">Screenshot</a>
    <a href={routeHref('community',{author:row.creator})}>Creator portfolio</a>
    {row.status==='published'&&<button disabled={busy} onClick={()=>post('download',{},row.id)}>Request GitHub ZIP</button>}
    </div>
    <details><summary>Setup and handoff</summary><p>Review external code before running commands.</p><pre>{[row.data.install,row.data.check,row.data.handoff].join('\n')}</pre>
    {row.data.demo&&<a href={row.data.demo} rel="noreferrer">External demo</a>}</details>
    {row.note&&<p>Reviewer notes / {row.note}</p>}
    {view==='mine'&&<div className="arc-actions">
      {canSubmit&&['published','changes_requested'].includes(row.status)&&<button disabled={busy} onClick={()=>revise(row)}>{row.status==='published'?'Submit update':'Submit revision'}</button>}
      {['pending','published','changes_requested'].includes(row.status)&&<button disabled={busy} onClick={()=>decide('withdrawn')}>{row.liveSha?'Withdraw update':'Withdraw'}</button>}
    </div>}
    {view==='queue'&&(row.status==='published'||row.liveSha)&&<button disabled={busy} onClick={()=>decide('suspended')}>Suspend listing</button>}
    {view==='queue'&&row.status==='pending'&&<form onSubmit={e=>{
      e.preventDefault();const fields=new FormData(e.currentTarget);
      decide('published',{verified:true,featured:fields.has('featured'),run:fields.get('run')})
    }}>
      <label>Successful Actions run ID<input name="run" required pattern="[0-9]+"/></label>
      <label className="arc-line"><input type="checkbox" required/>I reviewed ownership, duplicate listings, licensing, secret checks, dependency locks, the isolated build, startup tests and AI guide for this commit.</label>
      <label className="arc-line"><input type="checkbox" name="featured"/>Feature this project</label>
      <button disabled={busy}>Approve and publish</button>
      <button disabled={busy} type="button" onClick={()=>decide('changes_requested')}>Request changes</button>
      <button disabled={busy} type="button" onClick={()=>decide('rejected')}>Reject</button>
    </form>}
  </article>
 })}</div>
 <div className="arc-actions">{offset>0&&<button onClick={()=>page(offset-20)}>Previous page</button>}{data.more&&<button onClick={()=>page(offset+20)}>Next page</button>}</div>
 </section>
}
