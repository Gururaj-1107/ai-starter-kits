import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useDesk} from '../local-workspace/desk';

const reports=["deadlines", "backlog", "distribution", "trends", "history", "priority", "gaps", "progress"];
function Report({name}:{name:string}){
  const [page,go]=useState(0);
  const {data,error}=useDesk<{title:string;rows:Record<string,string|number>[];more:boolean}>('features/'+name+'?page='+page,{title:name,rows:[],more:false});
  const keys=Object.keys(data.rows[0]??{});
  return <section style={{overflow:'auto'}}><h2>{data.title}</h2>
    {error?<p role="alert">{error}</p>:data.rows.length?<table>
      <thead><tr>{keys.map(k=><th key={k}>{k.replaceAll('_',' ')}</th>)}</tr></thead>
      <tbody>{data.rows.map((r,i)=><tr key={i}>{keys.map(k=><td key={k}>{r[k]}</td>)}</tr>)}</tbody>
    </table>:<p>No matching records on this page.</p>}
    {page>0&&<button onClick={()=>go(page-1)}>Previous page</button>}
    {data.more&&<button onClick={()=>go(page+1)}>Next page</button>}
  </section>;
}
function Summary(){
  const [filter,setFilter]=useState('all');
  const path='features/reporting?state='+filter;
  const {data,error}=useDesk<{unit:string;rows:{category:string;state:string;total:number}[]}>(path,{unit:'',rows:[]});
  return <section><h2>Summary by category</h2>
    <label>Show status<select value={filter} onChange={e=>setFilter(e.target.value)}>
      <option>all</option><option>open</option><option>complete</option>
    </select></label>
    {error&&<p role="alert">{error}</p>}
    <ul>{data.rows.map(r=><li key={r.category+'-'+r.state}>{r.category} / {r.state}: {r.total} {data.unit}</li>)}</ul>
    <a href={'/api/'+path+'&format=csv'}>Download summary CSV</a></section>;
}
function Activity(){
  const {data,error}=useDesk<{id:number;entity:string;action:string;record_id:number;recorded_at:string}[]>('features/activity',[]);
  return <section><h2>Recent activity</h2>{error&&<p role="alert">{error}</p>}
    <ol>{data.map(r=><li key={r.id}>{r.recorded_at} UTC / {r.action} {r.entity} #{r.record_id}</li>)}</ol></section>;
}
function Board(){
  const path='features/kanban';
  const {data,error,act,busy}=useDesk<{id:string|number;title:string;lane:string}[]>(path,[]);
  const lanes=['Ready','Doing','Done'];
  return <section><h2>Kanban board</h2>{error&&<p role="alert">{error}</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:16}}>
      {lanes.map(l=><article key={l}><h3>{l}</h3>{data.filter(r=>r.lane===l).map(r=><label key={r.id}>{r.title}
        <select disabled={busy} value={l} onChange={e=>act(path,'POST',{id:r.id,lane:e.target.value})}>{lanes.map(v=><option key={v}>{v}</option>)}</select>
      </label>)}</article>)}
    </div></section>;
}
function Filters({views=false}:{views?:boolean}){
  const [term,set]=useState(''),[sort,order]=useState('title');
  const path=views?'features/saved-views':'features/filters';
  const {data,error,act}=useDesk<{rows:{id:number;title:string;topic:string;category:string}[];saved:{name:string;term:string;sort:string}[]}>(
    path+'?'+new URLSearchParams({q:term,sort}),{rows:[],saved:[]});
  return <section><h2>{views?'Saved views and filters':'Saved filters'}</h2>{error&&<p role="alert">{error}</p>}
    <label>Search<input value={term} maxLength={120} onChange={e=>set(e.target.value)}/></label>
    <label>Sort<select value={sort} onChange={e=>order(e.target.value)}>{['title','topic','category'].map(v=><option key={v} value={v}>{views&&v==='topic'?'Due date':v}</option>)}</select></label>
    <form onSubmit={e=>{e.preventDefault();void act(path,'POST',{term,sort,name:new FormData(e.currentTarget).get('name')});}}>
      <label>Filter name<input name="name" maxLength={50} required/></label><button>Save filter</button></form>
    {data.saved.map(r=><button key={r.name} onClick={()=>{set(r.term);order(r.sort);}}>{r.name}</button>)}
    <ul>{data.rows.map(r=><li key={r.id}>{r.title} / {r.topic} / {r.category}</li>)}</ul></section>;
}
function Discussion(){
  const path='features/comments';
  const {data,error,act,busy}=useDesk<{id:string;title:string;messages:{id:string;author:string;body:string}[]}[]>(path,[]);
  return <section><h2>Record discussions</h2>{error&&<p role="alert">Sign in with an assigned role and refresh discussions.</p>}
    {data.map(r=><article key={r.id}><h3>{r.title}</h3>
      {r.messages.map(m=><p key={m.id}>{m.author} / {m.body}</p>)}
      <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;
        if(await act(path,'POST',{record:r.id,body:new FormData(form).get('body')}))form.reset();}}>
        <label>Visible to everyone with access to this record<input required name="body" maxLength={1000}/></label>
        <button disabled={busy}>Post message</button></form></article>)}</section>;
}
function Inbox(){
 const path='features/notifications';
 const {data,error,act,busy}=useDesk<{event:string;title:string;read:boolean}[]>(path,[]);
 return <section><h2>Notifications</h2>{error&&<p role="alert">{error}</p>}
  {data.map(r=><p key={r.event}>{r.title} {r.read?'Read':<button disabled={busy} onClick={()=>act(path,'POST',{event:r.event})}>Mark read</button>}</p>)}</section>;
}
function ImportRows(){
 const path='features/csv-import';
 const {data,error}=useDesk<{fields:string[]}>(path,{fields:[]});
 const [csv,set]=useState(''),[mapping,map]=useState<number[]>([]),[preview,show]=useState<string[][]>([]),[message,warn]=useState('');
 const [busy,wait]=useState(false);
 const [headers,...rows]=csv.trim().split(/\r?\n/).map(line=>line.split(',').map(x=>x.trim()));
 async function submit(commit:boolean){
   wait(true);warn('');
   try{
    const columns=data.fields.map((_,i)=>mapping[i]??i);
    if(!rows.length||rows.length>25||new Set(columns).size!==columns.length||csv.includes('"')||rows.some(r=>r.length!==headers.length))throw Error('Check row lengths and select distinct columns. Use 1 to 25 unquoted rows.');
    const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({commit,rows:rows.map(r=>columns.map(i=>r[i]))})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    show(commit?[]:result.rows);
    if(commit){set('');warn('Import complete. Refresh the workspace to see the new rows.');}
   }catch(e){show([]);warn(e instanceof Error?e.message:'Check input.');}finally{wait(false);}
 }
 return <section><h2>Import new records</h2>{error?<p role="alert">{error}</p>:<>
   <label>Paste CSV with headers. Use unquoted values and whole numbers. Budgets are in cents.
   <textarea maxLength={5500} disabled={busy} value={csv} placeholder={data.fields.join(',')} onChange={e=>{set(e.target.value);map([]);show([]);warn('');}}/></label>
   {data.fields.map((field,i)=><label key={field}>{field}<select disabled={busy} value={mapping[i]??i} onChange={e=>{const next=mapping.slice();next[i]=Number(e.target.value);map(next);show([]);}}>
    {headers.map((h,j)=><option key={j} value={j}>{h}</option>)}</select></label>)}
   <button disabled={busy||!csv} onClick={()=>submit(false)}>Validate and preview</button>
   {preview.map((r,i)=><p key={i}>{r.join(' / ')}</p>)}
   {!!preview.length&&<button disabled={busy} onClick={()=>submit(true)}>Import {preview.length} rows</button>}
   <p role="status">{message}</p></>}</section>;
}
export function mount(features:string[]){
  const container=document.createElement('aside');
  container.setAttribute('aria-label','Project features');
  document.body.append(container);
  function Panel(){
    const [version,set]=useState(0);
    React.useEffect(()=>{
      const refresh=()=>set(v=>v+1);
      window.addEventListener('session-changed',refresh);
      return ()=>window.removeEventListener('session-changed',refresh);
    },[]);
    return <section style={{maxWidth:960,margin:'1rem auto',padding:'1rem'}}>
      {features.includes('calendar')&&<a href="/api/features/calendar">Download calendar (.ics)</a>}
      {features.some(name=>name!=='calendar')&&<button onClick={()=>set(version+1)}>Refresh project insights</button>}
      <div key={version}>{features.filter(f=>reports.includes(f)).map(name=><Report key={name} name={name}/>)}{features.includes('kanban')&&<Board/>}{features.includes('filters')&&<Filters/>}{features.includes('saved-views')&&<Filters views/>}{features.includes('bulk-status')&&<Batch/>}
        {features.includes('csv-import')&&<ImportRows/>}{features.includes('notifications')&&<Inbox/>}{features.includes('comments')&&<Discussion/>}{features.includes('reporting')&&<Summary/>}{features.includes('activity')&&<Activity/>}</div>
    </section>;
  }
  createRoot(container).render(<Panel/>);
}

function Batch(){
  const path='features/bulk-status';
  const {data,error,busy,act}=useDesk<{choices:string[];rows:{id:number;title:string;state:string|null}[]}>(path,{choices:[],rows:[]});
  const [ids,pick]=useState<number[]>([]),[status,set]=useState('');
  const value=status||data.choices[0];
  return <section><h2>Bulk status updates</h2>
    {error&&<p role="alert">{error}</p>}
    {!data.rows.length&&<p>No available records. Add records above and refresh project insights.</p>}
    {data.rows.map(r=><label key={r.id}>
      <input type="checkbox" checked={ids.includes(r.id)} disabled={busy||ids.length>=100&&!ids.includes(r.id)}
        onChange={e=>pick(e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>
      {r.title} {r.state}
    </label>)}
    <label>New status<select disabled={busy} value={value||''} onChange={e=>set(e.target.value)}>{data.choices.map(c=><option key={c}>{c}</option>)}</select></label>
    <button disabled={busy||!ids.length} onClick={async()=>{
      if(confirm('Mark '+ids.length+' selected records as '+value+'? This reloads the page and clears unsaved inputs.')&&
        await act(path,'POST',{ids,status:value}))location.reload();
    }}>Update {ids.length} selected</button>
  </section>;
}
