import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useDesk} from '../local-workspace/desk';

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
export function mount(features:string[]){
  const container=document.createElement('aside');
  container.setAttribute('aria-label','Project features');
  document.body.append(container);
  function Panel(){
    const [version,set]=useState(0);
    return <section style={{maxWidth:960,margin:'1rem auto',padding:'1rem'}}>
      {features.includes('calendar')&&<a href="/api/features/calendar">Download calendar (.ics)</a>}
      {features.some(name=>name!=='calendar')&&<button onClick={()=>set(version+1)}>Refresh project insights</button>}
      <div key={version}>{features.includes('reporting')&&<Summary/>}{features.includes('activity')&&<Activity/>}</div>
    </section>;
  }
  createRoot(container).render(<Panel/>);
}
