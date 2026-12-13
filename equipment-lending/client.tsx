import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Item={id:string;label:string;loan:string|null;holder:string|null;borrowed:boolean;mine:boolean;due:string;overdue:boolean};
function Board({user}:{user:User}){
  const {data,busy,error,act}=useDesk<Item[]>('items',[]);
  const admin=user.role==='custodian';
  const submit=(path:string)=>async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const form=event.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form)))) form.reset();
  };
  return <section>
    {error && <p role="alert">{error}</p>}
    {admin && <form onSubmit={submit('items')}>
      <label>Add equipment<input required name="label" /></label><button disabled={busy}>Submit</button>
    </form>}
    {!data.length && <p>No entries yet.</p>}
    {data.map(item=><article key={item.id}>
    <h3>{item.label}</h3>
    {!item.loan ? <><p>Available</p>{!admin && <form onSubmit={submit('items/'+item.id+'/reserve')}>
      <label>Days from today <input name="days" type="number" min="1" max="30" defaultValue="7" required /></label>
      <button disabled={busy}>Reserve</button></form>}</> :
      <><p>{item.borrowed?'Checked out':'Reserved'} {item.mine?'by you':item.holder} / {item.overdue?'Overdue':'Due'} {new Date(item.due).toLocaleString()}</p>
      {admin && (item.borrowed?['return']:item.overdue?['cancel']:['checkout','cancel']).map(action=>
        <button key={action} disabled={busy} onClick={()=>void act('loans/'+item.loan+'/'+action,'POST')}>{action}</button>)}</>}
    </article>)}
  </section>;
}
export default function AppScreen() {
  return <Workbench name="Reservations" tone="#2f5b7e" layout="agenda">
    <OpsShell title="Equipment Reservation Desk">{user=><Board user={user}/>}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
