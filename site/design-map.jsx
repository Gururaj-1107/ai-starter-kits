import React,{useState,useEffect} from 'react';
import {architecture} from './architect.mjs';
import {recordSchema} from './record-schema.mjs';
import {pilots} from './record-generator.mjs';

export default function DesignMap({plan,resolved,prepare}){
 const [tables,set]=useState();
 useEffect(()=>{
   let live=true;
   prepare(plan.configuration,[]).then(files=>architecture(files,resolved).Database).then(rows=>{if(live)set(rows);}).catch(()=>{if(live)set(false);});
   return ()=>{live=false;};
 },[plan.configuration]);
 if(!pilots.includes(resolved.template.id))return null;
 const models=plan.studio.models??[];
 return <section className="arc-block">
 <h3>Database and API designer</h3>
 <p>Base tables are read-only. Add records below to extend the schema. Each arrow points to a parent. Deleting a parent with linked records is blocked.</p>
 {!tables?<p role="status">{tables===false?'Schema preview unavailable':'Loading schema...'}</p>:
 <details><summary>Inspect {tables.length} starter tables</summary>
 {tables.map((t,i)=><p key={i}><code>{t.name}</code> {t.links.length>0&&' -> '+t.links.join(', ')}</p>)}</details>}
  {!!models.length&&<details><summary>Preview creation SQL and export diagram</summary>
 <p>For a fresh database. Existing tables need a reviewed migration and backup.</p>
 <pre style={{overflow:'auto'}}>{recordSchema(models)}</pre>
 <a download="records.mmd" href={'data:text/plain;charset=utf-8,'+encodeURIComponent('erDiagram\n'+models.map(m=>[m.id+' {\n int id PK\n'+m.fields.map(f=>' '+f.type+' '+f.id).join('\n')+'\n}',...[m.parent,m.peer].filter(Boolean).map(p=>p+' ||--o{ '+m.id+' : links')].join('\n')).join('\n'))}>Download Mermaid ER diagram</a></details>}
 {models.map((m,i)=><article className="record-diagram" key={m.id}>
 <strong>{i?m.label:plan.studio.entity} / custom_{m.id}</strong>{m.parent&&<p>parent_id &rarr; custom_{m.parent}.id</p>}
 {m.peer&&<p>peer_id &rarr; custom_{m.peer}.id (unique pair)</p>}<p>title (required) / status ({m.statuses.join(', ')})</p>
 {m.fields.map(f=><p key={f.id}>{f.label} / {f.type} {f.required?'required':'optional'}</p>)}
 <details><summary>API contract</summary><p>GET /api/records/{m.id}</p>
 {m.create&&<p>POST /api/records/{m.id}</p>}{m.update&&<p>PUT /api/records/{m.id}/:id</p>}{m.remove&&<p>DELETE /api/records/{m.id}/:id</p>}
 <pre>{JSON.stringify({title:plan.studio.samples[0],status:m.statuses[0],...Object.fromEntries(m.fields.map(f=>[f.id,f.sample])),...(m.parent?{parent_id:1}:{})},null,2)}</pre>
 </details></article>)}
 </section>;
}
