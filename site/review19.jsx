import React,{useEffect,useState} from 'react';
import {goals,modes,contextOptions} from './context20.mjs';
const docs=['PROJECT.md','ACCEPTANCE_CRITERIA.md','ARCHITECTURE.md','PROJECT_MEMORY.md','AGENTS.md','FIRST_PROMPT.md','NEXT_TASK.md','TASKS.md','CONTEXT_INDEX.json'];
const areas=[
 ['Interface',/\.(css|html|jsx|tsx)$/i,'Start with the interaction and its error states.'],
 ['API',/server|routes?|controllers?|app\.py|main\.go|Desk\.java/i,'Check request validation and response formats.'],
 ['Storage',/schema|database|migration|\.sql$|\.py$|\.go$|Desk\.java/i,'Check the schema and preserve existing records.'],
 ['Features',/features\//i,'Optional modules in this build.'],
 ['Tests',/test|check|verify/i,'Check the original workflow before making changes.'],
 ['Access & setup',/auth|session|compose|docker|requirements|pom.xml|go.mod|package.json/i,'Review setup and account boundaries before sharing.']
];
export default function Review({make,blocked,summary}){
 const [open,toggle]=useState(false),[files,set]=useState(null),[failed,fail]=useState(false);
 const [name,choose]=useState(docs[0]),[area,pick]=useState(0),[counts,measure]=useState(null);
 const [goal,aim]=useState('Continue'),[mode,chooseMode]=useState(0);
 const [budget,limit]=useState(2000),[agent,select]=useState('Generic'),[paths,include]=useState([]),[status,say]=useState('');
 useEffect(()=>{
  if(!open||blocked||files)return;
  fail(false);
  let alive=true;
  Promise.resolve().then(make).then(map=>{
   if(alive){if(!docs.every(d=>typeof map.get(d)==='string'))throw Error();set(map)}
  }).catch(()=>{if(alive)fail(true)});
  return ()=>{alive=false};
 },[open,blocked,files]);
 const sources=files?[...files.keys()].filter(p=>/\.(?:jsx?|mjs|tsx?|py|java|go|sql|html|css)$/.test(p)&&!p.includes('node_modules')):[];
 const packets=React.useMemo(()=>files?contextOptions(files,paths,sources,goal,agent):[],[files,paths,goal,agent]);
 const packet=packets[mode],count=counts?.[mode];
 useEffect(()=>{
  if(!packet)return;
  let active=true;
  measure(null);say('');
  import('./tokenizer.mjs').then(m=>{if(active)measure(packets.map(m.inputTokens))}).catch(()=>{if(active)measure(modes.map(()=>-1))});
  return ()=>{active=false};
 },[packets]);
 async function download(){
  try{
    const {archiveProject,downloadArchive}=await import('./archive.mjs');
    downloadArchive(archiveProject(new Map([['REVIEWED_PROMPT.md',packet]])),'reviewed-context.zip');
    say('Downloaded the exact message shown, without additional files.');
  }catch{say('Download failed. Copy the message instead.')}
 }
 const [,pattern,help]=areas[area];
 const related=files?[...files.keys()].filter(p=>pattern.test(p)&&p.length<180):[];
 const endpoints=files?[...new Set(related.flatMap(p=>[...String(files.get(p)).slice(0,50000).matchAll(/["'\x60](\/api(?:\/[\w.:-]+)*)["'\x60?]/g)].map(m=>m[1])))]:[];
 return <details className="review19" id="review19" onToggle={e=>toggle(e.currentTarget.open)}>
 <summary>Inspect architecture & AI handoff</summary>
 <p>{summary}</p>
 {blocked?<p>Finish or review your edits to regenerate this preview.</p>:failed?<p role="alert">Preview unavailable. Check your connection and reopen this panel.</p>:!files?<p>Preparing project documents…</p>:<>
 <h4>Explore generated files</h4>
 <div className="layer-tabs flow-map">{areas.map(([label],i)=><button key={label} type="button" aria-pressed={area===i} onClick={()=>pick(i)}>{label}</button>)}</div>
 <p>Interface → API → Storage · Features and access extend this path. Tests check it.</p>
 {area===2&&<p>Inferred tables · {[...new Set(related.flatMap(p=>[...String(files.get(p)).matchAll(/create table (?:if not exists )?([a-z_]+)/ig)].map(m=>m[1])))].join(', ')||'See the storage files below.'}</p>}
 <p>{help} Suggested by filename and literal references. Runtime links may differ.</p>
 <p>{related.join(' · ')||'No direct file match. Check PROJECT.md.'}</p>
 {!!endpoints.length&&<p>API references · {endpoints.slice(0,12).join(', ')}</p>}
 <label>Document in ZIP<select value={name} onChange={e=>choose(e.target.value)}>{docs.map(d=><option key={d}>{d}</option>)}</select></label>
 <pre data-document={name}>{files.get(name)}</pre>
 <h4>Prepare a separate agent message</h4>
 <p>Review your next task above. These copy options leave the ZIP unchanged.</p>
 <label>Task goal<select value={goal} onChange={e=>aim(e.target.value)}>{Object.keys(goals).map(g=><option key={g}>{g}</option>)}</select></label>
 <label>Agent for this message<select value={agent} onChange={e=>{select(e.target.value);measure(null);say('')}}>{['Generic','Codex','Claude Code','Cursor'].map(a=><option key={a}>{a}</option>)}</select></label>
 <label>Input token budget<select value={budget} onChange={e=>limit(+e.target.value)}>{[500,1000,2000,4000,8000,16000].map(v=><option key={v}>{v}</option>)}</select></label>
 <details><summary>Reference source files · {paths.length}</summary>{sources.map(p=><label key={p} style={{display:'block'}}><input type="checkbox" checked={paths.includes(p)} onChange={e=>{measure(null);say('');chooseMode(0);include(e.target.checked?[...paths,p]:paths.filter(x=>x!==p))}}/> {p}</label>)}</details>
 <label>Message contents<select value={mode} onChange={e=>{chooseMode(+e.target.value);say('')}}>{modes.map((m,i)=><option value={i} key={m} disabled={(i===1||i===2)&&!paths.length}>{m} · {counts?.[i]>0?counts[i]:'—'} tokens</option>)}</select></label>
 <p>Full eligible source · {sources.length} code files. Selected · {paths.length}. Excerpts include labeled line ranges. Compare estimates in the menu.</p>
 <pre>{packet}</pre>
 <p>{count==null?'Counting…':count<0?'Estimate unavailable':count+' estimated input tokens'} · Excludes files the agent reads and its replies.</p>
 {count>budget&&<p>Over budget. Reduce references or increase your limit.</p>}
 <button type="button" className="secondary" disabled={!count||count<0||count>budget} onClick={async()=>{try{await navigator.clipboard.writeText(packet);say('Message copied.')}catch{say('Select and copy the message above.')}}}>Copy reviewed message</button> <button type="button" className="secondary" disabled={!count||count<0||count>budget} onClick={download}>Download context ZIP</button><p role="status">{status}</p>
 </>}
 </details>
}