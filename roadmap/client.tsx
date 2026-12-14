import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';
type Skill={id:number;title:string;resource:string;mastered:number;unlocked:number;review:string;prerequisite:string};
function App(){
  const {data,error,act,busy}=useDesk<Skill[]>('skills',[]);
  const count=data.filter(s=>s.mastered).length;
  return <Desk title="Personal Learning Roadmap" description="Complete skills in order and revisit them weekly." busy={busy} error={error} loadDemo={()=>act('demo','POST')}>
    <progress value={count} max={data.length||1}/> {count} of {data.length} mastered
    <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await act('skills','POST',Object.fromEntries(new FormData(f))))f.reset();}}>
      <label>Skill<input required name="title"/></label><label>Learning resource<input required name="resource"/></label>
      <label>Prerequisite<select name="requires"><option value="">None</option>{data.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      <button disabled={busy}>Add skill</button></form>
    {data.map(s=><section key={s.id}><h2>{s.title}</h2><p>{s.resource}</p>
      {!s.unlocked?<p>Complete {s.prerequisite} first.</p>:<button disabled={busy} onClick={()=>act('master','POST',{id:s.id})}>{s.mastered?'Mark reviewed':'Mark mastered'}</button>}
      {s.review&&<p>Next review {s.review}</p>}</section>)}
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Skill map" tone="#415c32" layout="board">
    <App/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
