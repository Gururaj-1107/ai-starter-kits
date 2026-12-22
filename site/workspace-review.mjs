import {mismatches} from './coverage.mjs';
import {z} from 'zod';
import {sha256} from './project-version.mjs';
import {isSafeProjectPath} from '../catalog/schema.mjs';

const outcome=z.enum(['pass','fail','pending']);
const schema=z.strictObject({
  version:z.union([z.literal(1),z.literal(3)]),configuration:z.string(),template:z.string(),time:z.iso.datetime(),
  hashes:z.record(z.string().refine(isSafeProjectPath),z.string().regex(/^[a-f0-9]{64}$/).nullable()),
  checks:z.strictObject({doctor:outcome,build:outcome,test:outcome})
});
export async function verifyEvidence(opened,text){
  const r=schema.parse(JSON.parse(text));
  if(r.configuration!==opened.project?.configuration||r.template!==opened.project.template)throw Error();
  if(r.version===3){
    const different=await mismatches(opened.files,r.hashes);
    return {...r,stale:!!different.length,different};
  }
  const paths=Object.keys(opened.baseline?.hashes??{}).filter(p=>p!=='.env.example');
  const stale=!paths.length||paths.length!==Object.keys(r.hashes).length||
    (await Promise.all(paths.map(async p=>!opened.files.has(p)||await sha256(opened.files.get(p))!==r.hashes[p]))).some(Boolean)
    ||opened.changes.some(c=>c.status==='added'&&c.path!=='verification.json');
  return {...r,stale};
}

export function remember(value){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('starter-kits-history',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('recent');
    request.onerror=()=>reject();
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction('recent','readwrite');
      const store=tx.objectStore('recent');
      const get=store.get('configurations');
      let list;
      get.onsuccess=()=>{
        list=get.result??[];
        if(value!==undefined){
          list=value?[value,...list.filter(v=>v!==value)].slice(0,5):[];
          store.put(list,'configurations');
        }
      };
      tx.oncomplete=()=>{db.close();resolve(list);};
      tx.onabort=()=>{db.close();reject();};
    };
  });
}
