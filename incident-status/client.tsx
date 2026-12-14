import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';

type Service={id:number;name:string;status:string;events:{id:number;kind:string;note:string;start:number;end:number|null}[]};
const local=(ms:number)=>new Date(ms).toLocaleString();
function Dashboard(){
  const {data,busy,error,act}=useDesk<Service[]>('services',[]);
  const submit=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    for(const key of ['start','end']) if(values[key]) values[key]=new Date(String(values[key])).toISOString();
    if(await act(path,'POST',values)) form.reset();
  };
  return <Desk title="Incident Status Dashboard" description="Manual local log. Refresh for current maintenance status. Times use this device's timezone."
    busy={busy} error={error} loadDemo={()=>void act('demo','POST')}>
    <form onSubmit={submit('services')}><label>Service<input name="name" required/></label><button>Add service</button></form>
    {data.map(s=><section key={s.id}><h2>{s.name} / {s.status}</h2>
      {[s.status==='outage'?'resolved':'outage','maintenance'].map(kind=><form key={kind} onSubmit={submit('events')}>
        <input type="hidden" name="service" value={s.id}/><input type="hidden" name="kind" value={kind}/>
        {kind==='maintenance' && <><label>Start<input type="datetime-local" name="start" required/></label>
          <label>End<input type="datetime-local" name="end" required/></label></>}
        <label>{kind} note<input name="note" required/></label><button disabled={busy}>Record {kind}</button>
      </form>)}
      <ol>{s.events.map(e=><li key={e.id}>{local(e.start)} {e.end && ' to '+local(e.end)} / {e.kind} / {e.note}</li>)}</ol>
    </section>)}
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Service health" tone="#923325" layout="queue">
    <Dashboard/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
