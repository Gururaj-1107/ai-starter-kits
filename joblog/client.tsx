import React from 'react';
import {createRoot} from 'react-dom/client';
import {Workbench} from '../ops/workbench';
import {Desk,useDesk} from '../local-workspace/desk';

type Item={id:number,title:string,company:string,followup:string,closed:number,due:number,stage:string};
type Entry={id:number,day:string,job:number,stage:string};
function Planner(){
  const {data,busy,error,act}=useDesk<{jobs:Item[],events:Entry[]}>('joblog',{jobs:[],events:[]});
  const save=(route:string,id?:number)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(route,'POST',{...Object.fromEntries(new FormData(form)),id}))form.reset();
  };
  return <Desk title="Job Application Tracker" description="Log recruiting stages, plan interviews and prioritize due follow-ups with a dated application timeline." busy={busy} error={error} loadDemo={()=>act('demo','POST')}>
    <form onSubmit={save('jobs')}>
      <label>Role<input name="title" required/></label>
      <label>Company<input name="company" required/></label>
      <label>Follow up<input name="followup" type="date" required/></label>
      <button disabled={busy}>Track application</button>
    </form>
    {data.jobs.map(item=><section key={item.id}>
      <h2>{item.title} at {item.company} / {item.stage}</h2>
      {!item.closed&&<><p>{item.due?'Due now':'Next follow-up'} / {item.followup}</p>
        <form onSubmit={save('events',item.id)}>
          <label>Stage<select name="stage"><option>Interview</option><option>Offer</option><option>Rejected</option></select></label>
          <label>Event date<input required name="day" type="date"/></label>
          <label>Follow up or close<input required name="followup" type="date"/></label>
          <button disabled={busy}>Record stage</button>
        </form></>}
      <ol>{data.events.filter(entry=>entry.job===item.id).map(entry=><li key={entry.id}>{entry.day} / {entry.stage }</li>)}</ol>
    </section>)}
  </Desk>;
}

export default function AppScreen(){
  return <Workbench name="Job Application Tracker" tone="#126255" layout="agenda"><Planner/></Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
