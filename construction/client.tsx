import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';

type State={projects:{id:number;title:string;budget:number;actual:number;variance:number}[];
  milestones:{id:number;project:number;due:string;title:string;done:number}[];
  expenses:{id:number;project:number;supplier:string;material:string;cents:number;recorded:string}[]};
const money=(v:number)=>(v/100).toFixed(2);
function App(){
  const {data,error,busy,act}=useDesk<State>('desk',{projects:[],milestones:[],expenses:[]});
  const submit=(route:string,project?:number)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(route,'POST',{project,...Object.fromEntries(new FormData(form))}))form.reset();
  };
  return <Desk title="Construction Cost Planner" description="Record materials and track delivery against the original budget." error={error} busy={busy} loadDemo={()=>act('demo','POST')}>
    <a href="/api/report.csv">Download variance CSV</a>
    <fieldset disabled={busy}><legend>Project budgets</legend>
    <form onSubmit={submit('projects')}><label>Project<input name="title" required/></label>
      <label>Budget (cents)<input type="number" name="budget" min="1" required/></label><button>Create project</button></form>
    {data.projects.map(p=><article key={p.id}><h2>{p.title}</h2>
      <p>Planned {money(p.budget)} / Actual {money(p.actual)} / {money(Math.abs(p.variance))} {p.variance>0?'over budget':'remaining'}</p>
      <form onSubmit={submit('milestones',p.id)}><label>Milestone<input name="title" required/></label>
        <label>Due<input type="date" name="due" required/></label><button>Schedule</button></form>
      {data.milestones.filter(m=>m.project===p.id).map(m=><p key={m.id}>{m.due} / {m.title} {m.done?'Complete':<button onClick={()=>act('finish','POST',{id:m.id})}>Finish</button>}</p>)}
      <form onSubmit={submit('expenses',p.id)}><label>Supplier<input name="supplier" required/></label><label>Material<input name="material" required/></label>
        <label>Cost (cents)<input type="number" min="1" name="cents" required/></label><button>Record cost</button></form>
      {data.expenses.filter(m=>m.project===p.id).map(m=><p key={m.id}>{m.recorded} UTC / {m.supplier} / {m.material} / {money(m.cents)}</p>)}
    </article>)}
    </fieldset>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Site budget" tone="#704c25" layout="ledger">
    <App/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
