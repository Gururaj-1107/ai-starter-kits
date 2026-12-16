import React,{useEffect,useState} from 'react';
import {z} from 'zod';
import {blueprintSchema} from '../catalog/blueprint.mjs';
import {validatePlan} from './architect.mjs';
import {reviewContext} from '../catalog/handoff.mjs';
import {downloadArchive} from './archive.mjs';

const entry=z.strictObject({id:z.string().uuid(),saved:z.string().datetime(),title:z.string().trim().min(1).max(80),collection:z.string().max(50),
 draft:z.strictObject({schemaVersion:z.literal(1),configuration:z.string().regex(/^[a-z][a-z0-9-]{0,100}$/),brief:z.string().max(10000),blueprint:blueprintSchema.optional(),
 tasks:z.array(z.strictObject({area:z.string().max(100).optional(),text:z.string().trim().min(1).max(700),checks:z.array(z.string().trim().min(1).max(300)).max(8)})).max(24)})});
const backup=z.array(entry).max(50);
export function transaction(change){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('starter-kits-shelf',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('versions');
  let blocked=false;
  request.onblocked=()=>{blocked=true;reject()};
  request.onerror=()=>reject();
  request.onsuccess=()=>{
   const db=request.result;
   if(blocked){db.close();return}
   db.onversionchange=()=>db.close();
   let tx,store;
   try{
     tx=db.transaction('versions',change?'readwrite':'readonly');
     store=tx.objectStore('versions');
   }catch{db.close();reject();return}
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
export default function LocalShelf({catalog,draft,onOpen,readyToSave}){
 const [items,set]=useState([]),[title,name]=useState(''),[collection,group]=useState(''),[message,say]=useState('');
 async function update(change){
  try{set(await transaction(change));say(change?'Updated on this device.':'')}
  catch{say('Could not update. Check browser storage and the 50 version, 2 MB limit.')}
 }
 useEffect(()=>{void update()},[]);
 return <details className="saved-panel saved-device">
 <summary>
  <svg className="saved-icon" aria-hidden="true" viewBox="0 0 24 24">
   <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-4 0h8"/>
  </svg>
  <span>On this device<small>Save in this browser without signing in.</small></span>
  <span className="saved-count">{items.length} {items.length===1?'version':'versions'}</span>
  <svg className="saved-chevron" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
 </summary>
 <div className="saved-local">
 <p>Save the current plan or brief and prompts in this browser. Backups include these details. Keep private data out.</p>
 <div className="saved-fields">
 <label>Version name<input maxLength={80} value={title} onChange={e=>name(e.target.value)}/></label>
 <label>Collection<input maxLength={50} value={collection} onChange={e=>group(e.target.value)}/></label>
 </div>
 <div className="action-row">
 <button className="primary" disabled={!readyToSave||!title.trim()} onClick={()=>update(rows=>[{id:crypto.randomUUID(),title,collection,saved:new Date().toISOString(),draft},...rows])}>Save local version</button>
 <button className="secondary" disabled={!items.length} onClick={()=>downloadArchive(JSON.stringify(items),'starter-versions.json','application/json')}>Back up versions</button>
 </div>
 <label>Restore backup<input type="file" accept=".json" onChange={async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   try{
    if(file.size>2000000)throw Error();
    const imported=backup.parse(JSON.parse(await file.text()));
    if(new Set(imported.map(x=>x.id)).size!==imported.length)throw Error();
    for(const {draft} of imported){
      const areas=new Set(reviewContext(catalog.resolve(draft.configuration)).map(row=>row.id));
      if(draft.tasks.some(t=>t.area&&!areas.has(t.area)))throw Error();
      if(draft.blueprint){
        if(draft.configuration!==draft.blueprint.configuration||draft.tasks.length||draft.brief)throw Error();
        validatePlan(catalog,draft.blueprint);
      }
    }
    if(confirm('Add '+imported.length+' versions? Existing versions will be kept.'))await update(rows=>[...rows,...imported.filter(x=>!rows.some(r=>r.id===x.id))]);
   }catch{say('Invalid backup. Existing versions are unchanged.')}
 }}/></label>
 <p role="status">{message}</p>
 {items.map(item=><article key={item.id}><h3>{item.title}</h3>
 <p>{item.collection||'Personal'} / {item.draft.configuration} / {new Date(item.saved).toLocaleString()}</p>
 <div className="action-row">
 <button className="secondary" onClick={()=>onOpen(item.draft)}>Open version</button>
 <button className="text-button" onClick={()=>{if(confirm('Delete this local version?'))update(rows=>rows.filter(r=>r.id!==item.id))}}>Delete version</button>
 </div>
 </article>)}
 </div>
 </details>
}
