import React,{useEffect,useState} from 'react';
import {routeHref} from './routes.mjs';
import {authorize,PopupBlocked,type Provider,changed,useIdentity,workspaceRequest as api,logout} from './session';
import './account.css';

export function SignIn({done}:{done?:()=>void}){
 const {providers,demo,mode}=useIdentity();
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
 {mode==='checking'&&<p role="status">Checking sign-in availability...</p>}
 {providers.map(p=><button disabled={busy} className="secondary" key={p} onClick={()=>login(p)}>Continue with {p==='github'?'GitHub':'Google'}</button>)}
 {blocked&&providers.includes(blocked)&&<>
  <p>Continuing here leaves this page. Download any unsaved work first.</p>
  <button type="button" className="secondary" disabled={busy} onClick={()=>login(blocked,true)}>
    Continue with {blocked==='google'?'Google':'GitHub'} in this tab
  </button>
 </>}
 {demo&&<><strong>Local test accounts</strong>
 <p>Try the dashboard, submit a repository or review contributions. Sample data resets when this preview stops.</p>{['developer','contributor','maintainer'].map(role=><button key={role} disabled={busy} className="secondary" onClick={()=>run(async()=>{await api('v1/community-preview/session','POST',{role});await changed()})}>Try as {role}</button>)}
 <details className="provider-preview"><summary>Preview hosted sign-in</summary>
 <p>Example only. Real sign-in requires configured providers.</p>
 <button type="button" disabled className="secondary">Continue with Google</button>
 <button type="button" disabled className="secondary">Continue with GitHub</button>
 </details></>}
 {busy&&<p role="status">Waiting for sign-in...</p>}
 {mode==='unavailable'&&<><p>Cloud accounts are unavailable on this copy.</p>
 {location.hostname.endsWith('.github.io')||location.hostname==='127.0.0.1'||location.hostname==='localhost'?<a href="https://starter-kits.starter-kits-worker.workers.dev/login/">Log in on hosted Starter Kits</a>:null}</>}
 {error&&<p role="alert">{error}</p>}
 </div>
}
function Settings(){
 const {user,providers,demo}=useIdentity();
 const [accounts,set]=useState<string[]>([]),[busy,pending]=useState(false),[message,say]=useState(''),[sessions,count]=useState(0);
 async function load(){
  const rows=await api<{providerId:string}[]>('auth/list-accounts');
  set(rows.map(a=>a.providerId));
  count((await api<unknown[]>('auth/list-sessions')).length);
 }
 async function run(fn:()=>Promise<unknown>){
  if(busy)return;
  pending(true);
  try{say('');await fn();await load();say('Account updated.')}catch(e){say((e as Error).message)}finally{pending(false)}
 }
 useEffect(()=>{void load().catch(()=>say('Settings are temporarily unavailable.'))},[user?.id]);
 return <><strong>{user?.name} / {user?.email}</strong>
 <p>{sessions} active {sessions===1?'session':'sessions'}</p>
 {!demo&&accounts.length===1&&<p>Connect another provider with the same email before removing your only login.</p>}
 <button className="secondary" onClick={()=>run(()=>api('auth/revoke-other-sessions','POST',{}))}>Sign out other devices</button>
 {!demo&&providers.map(p=><button className="secondary" key={p} disabled={busy||!accounts.length||(accounts.includes(p)&&accounts.length<=1)} onClick={()=>run(()=>accounts.includes(p)?api('auth/unlink-account','POST',{providerId:p}):authorize(p,true))}>{accounts.includes(p)?'Disconnect':'Connect'} {p==='google'?'Google':'GitHub'}</button>)}
 <button className="secondary" onClick={()=>logout().catch(()=>say('Sign out failed. Please retry.'))}>Sign out</button>
 {!demo&&<button className="text-button" onClick={async()=>{
  if(prompt('Permanently delete your account and saved projects? Type DELETE to confirm.')!=='DELETE')return;
  try{await api('auth/delete-user','POST',{});await changed()}catch{say('Deletion failed. Sign in again and retry.')}
 }}>Delete account</button>}
 <p role="status">{message}</p></>
}
export function LoginPage({navigate,onSuccess}:{navigate:React.MouseEventHandler<HTMLAnchorElement>;onSuccess:()=>void}){
 const {user,mode}=useIdentity();
 const query=new URLSearchParams(location.search);
 const complete=query.has('complete');
 useEffect(()=>{if(complete)void changed().then(()=>window.close())},[complete]);
 return <section className="login-panel" aria-labelledby="login-heading">
 <span className="account-eyebrow">STARTER KITS / ACCOUNT</span>
 <h1 id="login-heading" tabIndex={-1}>{user?'Account settings':'Log in to Starter Kits'}</h1>
 {complete&&<p>Return to your original tab to continue.</p>}
 {(query.has('failed')||query.has('error'))&&<p role="alert">Sign-in was cancelled or could not finish. If you already have an account, use the original provider and connect another from settings.</p>}
 {mode==='checking'?<p role="status">Checking your session...</p>:user?<><a className="primary" href={routeHref('saved')} onClick={navigate}>Open saved projects</a><Settings key={user.id}/></>:<>
 <p>Save drafts across devices. Your first sign-in creates your account. You decide which projects to save.</p>
 <SignIn done={onSuccess}/>
 <a className="login-guest-link" href={routeHref('catalog')} onClick={navigate}>Browse as a guest</a>
 <p>Explore demos and download projects without an account.</p></>}
 </section>
}
