import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Entry={id:string;subject:string;priority:string;created:string;due:string;assigned:string|null;answered:string|null;late:boolean;response:string|null};
function Board({user}:{user:User}){
  const {data,error,busy,act}=useDesk<Entry[]>('tickets',[]);
  const post=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form))))form.reset();
  };
  return <fieldset disabled={busy}>
    {error&&<p role="alert">{error}</p>}
    {!data.length&&<p>No records yet.</p>}

    {user.role==='customer'&&<form onSubmit={post('tickets')}>
      <label>Request<input name="subject" required/></label><label>Priority<select name="priority"><option value="normal">Normal (24 hours)</option><option value="urgent">Urgent (2 hours)</option></select></label>
      <button>Open request</button></form>}
    {data.map(t=><article key={t.id}><h2>{t.subject}</h2>
      <strong>{t.priority} / {t.late?(t.answered?'Responded late':'Escalate now'):t.answered?'On time':'Open'}</strong>
      <p>Respond by {new Date(t.due).toLocaleString()}</p>
      <ol><li>Created {new Date(t.created).toLocaleString()}</li>
      {t.assigned&&<li>Assigned {new Date(t.assigned).toLocaleString()}</li>}
      {t.answered&&<li>Answered {new Date(t.answered).toLocaleString()}: {t.response}</li>}</ol>
      {!t.assigned&&user.role==='dispatcher'&&<form onSubmit={post('tickets/'+t.id+'/assign')}>
        <label>Agent account ID<input name="agent" required/></label><button>Assign agent</button></form>}
      {!t.answered&&user.role==='agent'&&<form onSubmit={post('tickets/'+t.id+'/respond')}>
        <label>Response<textarea name="response" required/></label><button>Send response</button></form>}
    </article>)}
  </fieldset>;
}
export default function AppScreen() {
  return <Workbench name="Service desk" tone="#265476" layout="queue">
    <OpsShell title="Service Request and SLA Management">{user=><Board user={user}/>}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
