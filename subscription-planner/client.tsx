import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';

type State={annual:number;monthly:number;categories:[string,number][];rows:{id:number;name:string;category:string;cents:number;cycle:string;renewal:string;cancelled:number}[]};
const money=(n:number)=>'$'+(n/100).toFixed(2);
function App(){
  const {data,busy,error,act}=useDesk<State>('budget',{annual:0,monthly:0,categories:[],rows:[]});
  const post=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();const form=e.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form))))form.reset();
  };
  return <Desk title="Subscription and Expense Planner" description="Local records on this device" busy={busy} error={error} loadDemo={()=>void act('demo','POST')}>
    <fieldset disabled={busy}>
    <p>Annual projection: {money(data.annual)} / monthly average: {money(data.monthly)}</p>
    <ul>{data.categories.map(([name,cents])=><li key={name}>{name}: {money(cents)} per year</li>)}</ul>
    <form onSubmit={post('subscriptions')}>
      <label>Subscription<input name="name" required/></label><label>Category<input name="category" required/></label>
      <label>Cost in cents<input type="number" name="cents" min="1" required/></label>
      <label>Billing<select name="cycle"><option>monthly</option><option>annual</option></select></label>
      <label>Next renewal<input name="renewal" type="date" required/></label><button>Add subscription</button>
    </form>
    <a href="/api/budget.csv">Download CSV</a>
    {data.rows.map(r=><article key={r.id}><h2>{r.name}</h2><p>{r.category} / {money(r.cents)} {r.cycle}</p>
      {r.cancelled?'Cancelled':<><p>Renews {r.renewal}</p><button onClick={()=>void act('cancel','POST',{id:r.id})}>Mark cancelled</button></>}</article>)}
    </fieldset>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Recurring spend" tone="#26684e" layout="ledger">
    <App/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
