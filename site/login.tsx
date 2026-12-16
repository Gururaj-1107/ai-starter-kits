import React,{useEffect,useState} from 'react';
import {routeHref} from './routes.mjs';
import {authorize,PopupBlocked,type Provider,changed,useIdentity,workspaceRequest as api,logout} from './session';
import './account.css';

function GoogleMark(){
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
  <path fill="#4285f4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.2H12v4.1h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.3-4.7 3.3-8z"/>
  <path fill="#34a853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8a6.6 6.6 0 0 1-10-3.4H2v2.8A11 11 0 0 0 12 23z"/>
  <path fill="#fbbc05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7H2a11 11 0 0 0 0 9.9z"/>
  <path fill="#ea4335" d="M12 5.3c1.7 0 3.2.6 4.4 1.7l3.2-3.1A11 11 0 0 0 2 7l3.7 2.9A6.6 6.6 0 0 1 12 5.3z"/>
 </svg>
}

const sampleIcons = {
 developer: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
 contributor: 'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
 maintainer: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Zm-3.5 10 2.5 2.5 4.5-5',
};

export function SignIn({done,intro}:{done?:()=>void;intro?:React.ReactNode}){
 const {providers,demo,mode}=useIdentity();
 const localGoogle=demo&&location.origin==='http://127.0.0.1:4181'&&document.querySelector('[data-oauth-preview]');
 const [busy,set]=useState(false),[error,warn]=useState('');
 const [blocked,offer]=useState<Provider|null>(null);
 async function login(provider:Provider,here=false){
  offer(null);set(true);warn('');
  try{await authorize(provider,false,here);if(!here)done?.()}
  catch(e){if(e instanceof PopupBlocked)offer(provider);warn((e as Error).message)}
  finally{set(false)}
 }
 async function run(action:()=>Promise<void>){
  set(true);warn('');
  try{await action();done?.()}catch(e){warn((e as Error).message)}finally{set(false)}
 }
 return <div className="auth-options">
 {intro}
 <div className="auth-providers">
 {mode==='checking'&&<p role="status">Checking sign-in availability...</p>}
 {localGoogle?<a className="google-login" href="http://localhost:4182/login/" target="_blank" rel="noopener">
   <GoogleMark/>Open Google sign-in</a>:
   (providers.includes('google')||demo)&&<button type="button" className="google-login" disabled={busy||demo}
   onClick={()=>login('google')}><GoogleMark/>Continue with Google</button>}
 {providers.includes('github')&&<button type="button" className="secondary" disabled={busy}
   onClick={()=>login('github')}>Continue with GitHub</button>}
 {error&&<p role="alert">{error}</p>}
 {blocked&&providers.includes(blocked)&&<>
  <p>Continuing here leaves this page. Download any unsaved work first.</p>
  <button type="button" className="secondary" disabled={busy} onClick={()=>login(blocked,true)}>
    Continue with {blocked==='google'?'Google':'GitHub'} in this tab
  </button>
 </>}
 {demo&&(localGoogle?<p className="local-google-note">Google opens a separate local workspace in a new tab.</p>:
   <details className="local-google-note"><summary>Google setup required</summary>
     <p>Use a dedicated Google web client on localhost. Save its JSON in worker/.dev.vars.google.json and restart the full preview. See docs/STUDIO_5.md.</p>
   </details>)}
 </div>
 {demo&&
   <section className="sample-logins" aria-label="Local test accounts">
    <strong>Try a sample account</strong>
    <div>{Object.entries(sampleIcons).map(([role,path])=>
     <button key={role} type="button" aria-label={'Try as '+role} disabled={busy}
      onClick={()=>run(async()=>{await api('v1/community-preview/session','POST',{role});await changed()})}>
      {intro&&<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d={path}/></svg>}
      {'Try as '+role}</button>)}</div>
    <p>Sample data resets when the preview stops.</p>
   </section>
 }
 {busy&&<p role="status">Waiting for sign-in...</p>}
 {mode==='unavailable'&&<><p>Cloud accounts are unavailable on this copy.</p>
 {location.hostname.endsWith('.github.io')||location.hostname==='127.0.0.1'||location.hostname==='localhost'?<a href="https://starter-kits.starter-kits-worker.workers.dev/login/">Log in on hosted Starter Kits</a>:null}</>}
 </div>
}
function Settings(){
 const {user,providers,demo}=useIdentity();
 const [loaded,ready]=useState(false);
 const [rows,set]=useState<{id:string;providerId:string}[]>([]),[busy,pending]=useState(false),[message,say]=useState(''),[sessions,count]=useState(0);
 const accounts=rows.map(row=>row.providerId);
 async function load(){
  set(await api<{id:string;providerId:string}[]>('auth/list-accounts'));ready(true);
  count((await api<unknown[]>('auth/list-sessions')).length);
 }
 async function run(fn:()=>Promise<unknown>){
  if(busy)return;
  pending(true);
  try{say('');await fn();await load();say('Account updated.')}catch(e){say((e as Error).message)}finally{pending(false)}
 }
 useEffect(()=>{void load().catch(()=>say('Settings are temporarily unavailable.'))},[user?.id]);
 const [broken,setBroken]=useState(false);
 const avatar=user?.image;
 const showPhoto=!broken&&avatar&&/^https:\/\/(?:lh[0-9]+\.googleusercontent\.com|avatars\.githubusercontent\.com)\//i.test(avatar);
 const github=accounts.includes('github');
 return <div className="account-details">
 <div className="account-person">
   {showPhoto?<img width="56" height="56" alt="" src={avatar} referrerPolicy="no-referrer" onError={()=>setBroken(true)}/>:
     <span aria-hidden="true">{user?.name?.slice(0,1).toUpperCase()||'?'}</span>}
   <div><strong>{user?.name}</strong><p>{user?.email}</p>
   <small>{demo?'Temporary sample account':user?.emailVerified?'Verified email':'Email verification required'}</small></div>
 </div>
 <a className="primary" href={routeHref('saved')}>Open saved projects</a>
 {!demo&&<section>
   <h2>Sign-in methods</h2>
   <p>Connect a second login using the same verified email. Keep at least one sign-in method connected.</p>
   {!loaded&&!message&&<p role="status">Checking connections...</p>}
   {providers.map(p=>{
     const row=rows.find(r=>r.providerId===p);
     const only=row&&!providers.some(other=>other!==p&&accounts.includes(other));
     const label=p==='google'?'Google':'GitHub';
     return <div className="provider-row" key={p}>
       <div><strong>{label}</strong><small>{!loaded?'Checking':row?'Connected':'Not connected'}</small></div>
       <button className="secondary" disabled={busy||!loaded||!accounts.length||Boolean(only)}
         onClick={()=>run(()=>row?api('auth/unlink-account','POST',{accountId:row.id}):authorize(p,true))}>
         {row?'Disconnect':'Connect'} {label}
       </button>
     </div>
   })}
 </section>}
 <p role="status">{busy?'Updating your account...':message}</p>
 {loaded&&!demo&&<section>
   <h2>Contribute a starter</h2>
   {github&&user?.emailVerified?<><p>GitHub connected. Submit a public commit for maintainer review.</p>
    <a href={routeHref('community')}>Open community submissions</a></>:
    <p>{github?'Verify your email with your provider first.':providers.includes('github')?'Connect GitHub above to submit a public repository.':'GitHub is unavailable on this preview.'} You can still download and save projects.</p>}
 </section>}
 <section><h2>Sessions</h2>
 {sessions>0&&<p>{sessions} active {sessions===1?'session':'sessions'}</p>}
 <div className="session-actions">
 <button className="secondary" disabled={busy} onClick={()=>logout().catch(()=>say('Sign out failed. Please retry.'))}>Sign out</button>
 <button className="secondary" disabled={busy||sessions<2} onClick={()=>run(()=>api('auth/revoke-other-sessions','POST',{}))}>Sign out other devices</button>
 </div></section>
 {!demo&&<details><summary>Delete account</summary>
 <p>This permanently removes your saved projects, collections and submissions.</p>
 <button className="text-button" disabled={busy} onClick={async()=>{
  if(prompt('Permanently delete your account and saved projects? Type DELETE to confirm.')!=='DELETE')return;
  pending(true);
  try{await api('auth/delete-user','POST',{});await changed()}catch{say('Deletion failed. Sign in again and retry.')}finally{pending(false)}
 }}>Permanently delete account</button></details>}
 </div>
}
export function LoginPage({navigate,onSuccess}:{navigate:React.MouseEventHandler<HTMLAnchorElement>;onSuccess:()=>void}){
 const {user,mode,demo,providers}=useIdentity();
 const query=new URLSearchParams(location.search);
 const complete=query.has('complete');
 useEffect(()=>{if(complete)void changed().then(()=>window.close())},[complete]);
 return <section className={user?"login-panel account-panel":"login-panel"} aria-labelledby="login-heading">
 <span className="account-eyebrow">STARTER KITS / ACCOUNT</span>
 <h1 id="login-heading" tabIndex={-1}>{user?'Account settings':'Log in to Starter Kits'}</h1>
 {complete&&<p>Return to your original tab to continue.</p>}
 {(query.has('failed')||query.has('error'))&&<p role="alert">Sign-in was cancelled or could not finish. If you already have an account, use the original provider and connect another from settings.</p>}
 {mode==='checking'?<p role="status">Checking your session...</p>:user?<Settings key={user.id}/>:<>
 <p>{demo?'Explore a temporary workspace with a sample account. Real sign-in uses a separate preview.':'Your first sign-in creates a workspace. Use the same sign-in method next time to access saved projects.'}</p>
 <SignIn done={onSuccess}/>
 {!demo&&mode==='anonymous'&&<p>{providers.includes('google')&&'Google is enough for saving projects. '}Submitting a repository requires GitHub. {providers.includes('github')?'Sign in with GitHub or connect it later in Account settings.':'GitHub is unavailable on this copy.'} Matching emails alone never join accounts.</p>}
 <a className="login-guest-link" href={routeHref('catalog')} onClick={navigate}>Browse as a guest</a>
 <p>Explore demos and download projects without an account.</p></>}
 </section>
}
