import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';

type State={id:number;title:string;metric:string;runs:{id:number;parameters:object;value:number;notes:string;created:string}[]}[];

function App(){
  const {data,busy,error,act}=useDesk<State>('experiments',[]);
  const post=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();const form=e.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form))))form.reset();
  };
  return <Desk title="Research Experiment Tracker" description="Local records on this device" busy={busy} error={error} loadDemo={()=>void act('demo','POST')}>
    <fieldset disabled={busy}>
    <form onSubmit={post('experiments')}><label>Experiment<input name="title" required/></label>
      <label>Metric and units<input name="metric" required/></label><button>Create experiment</button></form>
    <a href="/api/history">Export run history (JSON)</a>
    {data.map(e=><article key={e.id}><h2>{e.title}</h2>
      <form onSubmit={post('runs')}>
        <input type="hidden" name="experiment" value={e.id}/>
        <label>Parameters (JSON)<textarea name="parameters" placeholder='{"seed":1}' required/></label>
        <label>{e.metric}<input type="number" name="value" step="any" required/></label>
        <label>Reproduction notes<textarea name="notes"/></label><button>Record run</button>
      </form>
      {e.runs.map(r=><section key={r.id}><h3>{r.created} UTC / {r.value} {e.metric}</h3>
        <p>Change from first run: {r.value-e.runs[0].value}</p><code>{JSON.stringify(r.parameters)}</code><p>{r.notes}</p></section>)}
    </article>)}
    </fieldset>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Lab notebook" tone="#22646b" layout="ledger">
    <App/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
