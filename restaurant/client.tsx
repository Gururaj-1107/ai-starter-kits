import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {OpsShell,type User} from '../ops/client';
import {useDesk} from '../local-workspace/desk';

type BoardData={menu:{id:string;title:string;cents:number;available:boolean}[];
  orders:{id:string;seat:number;items:string;total:number;status:'queued'|'cooking'|'served'}[];
  sales:{sale_day:string;bills:string;total:string}[]};
const money=(cents:number|string)=>(Number(cents)/100).toFixed(2);
const stages={queued:'cooking',cooking:'served',served:'paid'};
function Board({user}:{user:User}){
  const {data,error,busy,act}=useDesk<BoardData>('board',{menu:[],orders:[],sales:[]});
  const manager=user.role==='manager';
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    const items=data.menu.filter(m=>Number(fields[m.id])>0).map(m=>({dish:m.id,qty:fields[m.id]}));
    if(await act(manager?'menu':'orders','POST',manager?fields:{seat:fields.seat,items}))form.reset();
  }
  return <fieldset disabled={busy}><legend>Dining room</legend>
    {error&&<p role="alert">{error}</p>}<button onClick={()=>location.reload()}>Refresh tickets</button>
    {manager&&<><form onSubmit={submit}><label>Menu item<input name="title" required/></label>
      <label>Price (cents)<input name="cents" type="number" required min="1"/></label><button>Add dish</button></form>
      {data.menu.map(m=><p key={m.id}>{m.title} / {money(m.cents)} <button onClick={()=>act('availability','POST',{id:m.id,available:!m.available})}>{m.available?'Mark sold out':'Restock'}</button></p>)}
      <h2>Daily sales (UTC)</h2>{data.sales.map(d=><p key={d.sale_day}>{d.sale_day} / {d.bills} bills / {money(d.total)}</p>)}</>}
    {user.role==='server'&&<form onSubmit={submit}><label>Table number<input name="seat" type="number" min="1" max="500" required/></label>
      {data.menu.filter(m=>m.available).map(m=><label key={m.id}>{m.title} / {money(m.cents)}<input name={m.id} type="number" min="0" max="50" placeholder="Quantity"/></label>)}
      <button>Send to kitchen</button></form>}
    {data.orders.map(o=><article key={o.id}><h2>Table {o.seat} / {o.status}</h2><p>{o.items} / Total {money(o.total)}</p>
      {user.role===(o.status==='queued'?'kitchen':'server')&&<button onClick={()=>act('advance','POST',{id:o.id,status:stages[o.status]})}>Mark {stages[o.status]}</button>}
    </article>)}
  </fieldset>;
}
export default function AppScreen() {
  return <Workbench name="Service floor" tone="#8d3327" layout="board">
    <OpsShell title="Restaurant Service">{user=><Board user={user}/>}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
