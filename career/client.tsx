import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';
type Job={id:number,title:string,company:string,interview:string,followup:string,overdue:number};
type Goal={id:number,job:number,kind:string,title:string,done:number};
function Career(){
 const {data,error,busy,act}=useDesk<{jobs:Job[],goals:Goal[]}>('career',{jobs:[],goals:[]});
 const save=(name:string,job?:number)=>async(e:React.FormEvent<HTMLFormElement>)=>{
   e.preventDefault();const form=e.currentTarget;
   if(await act(name,'POST',{...Object.fromEntries(new FormData(form)),job}))form.reset();
 };
 return <Desk title="Career Development Dashboard" description="Prioritize applications by next follow-up." busy={busy} error={error} loadDemo={()=>act('demo','POST')}>
 <form onSubmit={save('jobs')}><label>Company<input required name="company"/></label><label>Role<input required name="title"/></label>
 <label>Follow up<input required type="date" name="followup"/></label><button disabled={busy}>Add application</button></form>
 {data.jobs.map(j=><section key={j.id}><h2>{j.title} / {j.company}</h2><p>{j.interview?'Interview '+j.interview:'Applied'} / Follow up {j.followup} {j.overdue?'(overdue)':''}</p>
 <form onSubmit={save('interviews',j.id)}><label>Interview date<input required type="date" name="interview"/></label><label>Next follow-up<input required type="date" name="followup"/></label><button disabled={busy}>Schedule interview</button></form>
 <form onSubmit={save('goals',j.id)}><label>Type<select name="kind"><option>Skill gap</option><option>Portfolio</option></select></label><label>Milestone<input required name="title"/></label><button disabled={busy}>Add milestone</button></form>
 {data.goals.filter(g=>g.job===j.id).map(g=><p key={g.id}>{g.kind} / {g.title} {g.done?'Completed':<button disabled={busy} onClick={()=>act('complete','POST',{id:g.id})}>Complete</button>}</p>)}</section>)}</Desk>;
}

export default function AppScreen() {
  return <Workbench name="Application journal" tone="#62482c" layout="agenda">
    <Career />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
