import {useEffect,useSyncExternalStore} from 'react';
import {routeHref} from './routes.mjs';

type Identity={id:string;name:string;email:string;emailVerified?:boolean;image?:string|null};
export type Provider='github'|'google';
type State={mode:'anonymous'|'ready'|'unavailable'|'checking';user?:Identity;providers:Provider[];demo?:boolean};
let state:State={mode:'checking',providers:[]};
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
const key='sk-session-change';
function set(next:State){
 state=next;
 listeners.forEach(fn=>fn());
}
export async function workspaceRequest<T>(path:string,method='GET',data?:unknown):Promise<T>{
 const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 const result=await r.json().catch(()=>{throw Error('Workspace unavailable. You can still download locally.')});
 if(r.status===401&&state.user)void refresh();
 if(!r.ok)throw Error(result.error||result.message||'Please try again.');
 return result;
}
let pending:Promise<void>|undefined;
export function refresh(){
 if(!pending)pending=(async()=>{
  try{
   const status=await workspaceRequest<{savedProjects:boolean;providers?:Provider[];demo?:boolean}>('v1/status');
   if(!status.savedProjects){set({mode:'unavailable',providers:[]});return}
   const session=await workspaceRequest<{user:Identity}|null>('auth/get-session');
   set({mode:session?.user?'ready':'anonymous',user:session?.user,providers:status.providers??['github'],demo:status.demo});
   if(session?.user)try{localStorage.setItem('sk-known','1')}catch{}
  }catch{set({mode:'unavailable',providers:[]})}
 })().finally(()=>{pending=undefined});
 return pending;
}
export async function changed(){
 await pending;
 await refresh();
 try{localStorage.setItem(key,String(Date.now()))}catch{}
}
export async function logout(){await workspaceRequest('auth/sign-out','POST',{});await changed()}
export function useIdentity(page?:string){
 const view=useSyncExternalStore(subscribe,()=>state);
 useEffect(()=>{
  if(!page)return;
  let known=false;
  try{known=localStorage.getItem('sk-known')==='1'}catch{}
  if(['saved','login','dashboard','community'].includes(page)||known&&state.mode==='checking')void refresh();
  const sync=(e:StorageEvent)=>{if(e.key===key)void refresh()};
  const active=()=>{if(state.user||state.mode==='anonymous')void refresh()};
  window.addEventListener('storage',sync);window.addEventListener('focus',active);
  const timer=setInterval(()=>{if(!document.hidden&&state.user)void refresh()},300000);
  return ()=>{clearInterval(timer);window.removeEventListener('storage',sync);window.removeEventListener('focus',active)};
 },[page]);
 return view;
}
export class PopupBlocked extends Error {}
export async function authorize(provider:Provider,link=false,sameTab=false){
 const w=sameTab?null:window.open('about:blank','_blank','popup,width=540,height=720');
 if(!sameTab&&!w)throw new PopupBlocked(link?'Allow pop-ups to connect this account. Your existing login still works.':'Your browser blocked the sign-in window. Allow pop-ups or use this tab.');
 if(w)w.opener=null;
 try{
  const result=await workspaceRequest<{url:string}>(link?'auth/link-social':'auth/sign-in/social','POST',{
    provider,callbackURL:sameTab?routeHref('login'):routeHref('login',{complete:'1'}),errorCallbackURL:routeHref('login',{failed:'1'}),disableRedirect:true});
  const dest=new URL(result.url);
  if(dest.origin!==(provider==='github'?'https://github.com':'https://accounts.google.com'))throw Error('Unexpected sign-in destination.');
  if(!w){
    location.assign(dest.href);
    return;
  }
  w.location.href=dest.href;
  await new Promise<void>((resolve,reject)=>{
   const started=Date.now();
   const poll=setInterval(()=>{
    if(w.closed||Date.now()-started>180000){
      clearInterval(poll);
      if(!w.closed)w.close();
      void changed().then(async()=>{
        if(!state.user)throw Error('Sign-in did not finish. Retry or continue as guest.');
        if(link){
          const accounts=await workspaceRequest<{providerId:string}[]>('auth/list-accounts');
          if(!accounts.some(a=>a.providerId===provider))throw Error('Connection cancelled or incomplete. Check that both providers use the same verified email. Your original login still works.');
        }
        resolve();
      }).catch(reject);
    }
   },600);
  });
 }catch(e){w?.close();throw e}
}
