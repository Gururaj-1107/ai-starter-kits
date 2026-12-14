import React,{useEffect,useState} from 'react';
import {z} from 'zod';
import {blueprintSchema} from '../catalog/blueprint.mjs';
import {downloadArchive} from './archive.mjs';

const entry=z.strictObject({id:z.string().uuid(),saved:z.string().datetime(),title:z.string().trim().min(1).max(80),collection:z.string().max(50),
 draft:z.strictObject({schemaVersion:z.literal(1),configuration:z.string().regex(/^[a-z][a-z0-9-]{0,100}$/),brief:z.string().max(10000),blueprint:blueprintSchema.optional(),
 tasks:z.array(z.strictObject({area:z.string().max(100).optional(),text:z.string().max(700),checks:z.array(z.string().max(300)).max(8)})).max(24)})});
const backup=z.array(entry).max(50);
function transaction(change){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('starter-kits-shelf',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('versions');
  request.onerror=()=>reject();
  request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('versions','readwrite'),store=tx.objectStore('versions');
   let result;
   tx.oncomplete=()=>{db.close();resolve(result)};
   tx.onabort=()=>{db.close();reject()};
   const get=store.get('entries');
   get.onsuccess=()=>{
    try{
     const rows=backup.parse(get.result??[]);
     result=change?backup.parse(change(rows)):rows;
     if(new Blob([JSON.stringify(result)]).size>2000000)throw Error();
     if(change)store.put(result,'entries');
    }catch{tx.abort()}
   };
  };
 });
}
export default function LocalShelf({draft,onOpen,readyToSave}){
 const [items,set]=useState([]),[title,name]=useState(''),[collection,group]=useState(''),[message,say]=useState('');
 async function update(change){
  try{set(await transaction(change));say(change?'Updated on this device.':'')}
  catch{say('Could not update. Check browser storage and the 50 version, 2 MB limit.')}
 }
 useEffect(()=>{void update()},[]);
 return <details className="arc-block"><summary>On this device ? {items.length} versions</summary>
 <p>Save the current plan or brief and prompts in this browser. Backups include these details. Keep private data out.</p>
 <label>Version name<input maxLength={80} value={title} onChange={e=>name(e.target.value)}/></label>
 <label>Collection<input maxLength={50} value={collection} onChange={e=>group(e.target.value)}/></label>
 <button disabled={!readyToSave||!title.trim()} onClick={()=>update(rows=>[{id:crypto.randomUUID(),title,collection,saved:new Date().toISOString(),draft},...rows])}>Save local version</button>
 <button disabled={!items.length} onClick={()=>downloadArchive(JSON.stringify(items),'starter-versions.json','application/json')}>Back up versions</button>
 <label>Restore backup<input type="file" accept=".json" onChange={async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   try{
    if(file.size>2000000)throw Error();
    const imported=backup.parse(JSON.parse(await file.text()));
    if(new Set(imported.map(x=>x.id)).size!==imported.length)throw Error();
    if(imported.some(x=>x.draft.blueprint&&x.draft.configuration!==x.draft.blueprint.configuration))throw Error();
    if(confirm('Add '+imported.length+' versions? Existing versions will be kept.'))await update(rows=>[...rows,...imported.filter(x=>!rows.some(r=>r.id===x.id))]);
   }catch{say('Invalid backup. Existing versions are unchanged.')}
 }}/></label>
 <p role="status">{message}</p>
 {items.map(item=><article key={item.id}><h3>{item.title}</h3>
 <p>{item.collection||'Personal'} / {item.draft.configuration} / {new Date(item.saved).toLocaleString()}</p>
 <button onClick={()=>onOpen(item.draft)}>Open version</button>
 <button onClick={()=>{if(confirm('Delete this local version?'))update(rows=>rows.filter(r=>r.id!==item.id))}}>Delete version</button>
 </article>)}
 </details>
}
