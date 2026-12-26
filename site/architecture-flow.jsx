import React,{useState} from 'react';
import './insights.css';

export function ArchitectureFlow({kit,traits}){
 const [selected,choose]=useState(0);
 const nodes=kit?[
  ['Interface',kit.port?'Browser':'Terminal',kit.workflow],
  ['Runtime',kit.stack.split(' / ').slice(0,2).join(' · '),kit.runtime],
  ...(kit.stack.split(' / ').length>3?[['Tools',kit.stack.split(' / ').slice(2).filter(x=>!['DuckDB','SQLite','PostgreSQL','Parquet'].includes(x)).join(' · '),kit.design]]:[]),
  ['Storage',kit.stack.split(' / ').find(x=>/^(SQLite|DuckDB|PostgreSQL|TSV|JSON|Parquet)$/.test(x))||'Local files',kit.storage||kit.design],
 ]:[
  ['Interface','React','Start with the included workflow in the browser.'],
  ['API','Express',runtime(traits)],
  ...(traits.auth==='account'?[['Access','Better Auth','Each account has an isolated workspace.']]:[]),
  ['Storage',traits.database==='postgres'?'PostgreSQL':'SQLite',traits.needsDocker?'Use the bundled Compose configuration.':'Review local persistence settings before changing the schema.']
 ];
 const index=Math.min(nodes.length-1,selected);
 return <div className="architecture-flow">
 <div role="group" aria-label="Explore project layers">{nodes.map(([name,value],i)=>
  <button key={name} type="button" aria-pressed={index===i} onClick={()=>choose(i)}><small>{name}</small>{value}</button>)}</div>
 <p aria-live="polite">{nodes[index][2]||'See the launch guide for this configuration.'}</p>
 </div>
}
function runtime(traits){
 return traits.deployment==='docker'?'Start the server with Docker Compose.':'Start the Node.js server locally.';
}
