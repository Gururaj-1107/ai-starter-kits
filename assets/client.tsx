import { Workbench } from '../ops/workbench';
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';
type Asset={id:number,title:string,collection:string,tags:string};
type Version={id:number,filename:string,digest:string,created:string,asset:number};
function Library(){
 const {data,error,busy,act}=useDesk<{assets:Asset[],versions:Version[]}>('library',{assets:[],versions:[]});
 const [query,find]=useState(''),[message,warn]=useState('');
 const submit=(asset?:number)=>async(e:React.FormEvent<HTMLFormElement>)=>{
   e.preventDefault();
   const form=e.currentTarget;
   const values=new FormData(form),file=values.get('file');
   if(!(file instanceof File)||file.size>25*1024*1024)return warn('Select a file up to 25 MiB.');
   try{
     const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
     const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
     values.delete('file');warn('');
     if(await act(asset?'versions':'assets','POST',{...Object.fromEntries(values),asset,filename:file.name,digest}))form.reset();
   }catch{warn('File could not be read. Try localhost in a secure browser.');}
 };
 return <Desk title="Digital Asset Library" description="Files stay on this device. Only metadata and checksums are saved." busy={busy} error={message||error} loadDemo={()=>act('demo','POST')}>
 <form onSubmit={submit()}>{['title','collection','tags'].map(n=><label key={n}>{n}<input required name={n} maxLength={120}/></label>)}
 <label>Source file<input type="file" name="file" required/></label><button disabled={busy}>Register asset</button></form>
 <label>Search collections and tags<input value={query} onChange={e=>find(e.target.value)}/></label>
 {data.assets.filter(a=>[a.collection,a.title,a.tags].join(' ').toLowerCase().includes(query.toLowerCase())).map(a=><section key={a.id}>
 <h2>{a.title}</h2><p>{a.collection} / {a.tags}</p>
 {data.versions.filter(v=>v.asset===a.id).map(v=><p key={v.id} style={{overflowWrap:'anywhere'}}>{v.created} / {v.filename} / {v.digest}</p>)}
 <form onSubmit={submit(a.id)}><label>Updated file<input type="file" required name="file"/></label><button disabled={busy}>Add version</button></form></section>)}</Desk>;
}

export default function AppScreen() {
  return <Workbench name="Asset library" tone="#08605d" layout="board">
    <Library />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
