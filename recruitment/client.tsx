import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {OpsShell,type User} from '../ops/client';
import {useDesk} from '../local-workspace/desk';

type Job={id:string;title:string};
type BoardData={jobs:Job[];candidates:(Job&{candidate:string;stage:string;interview:string;skill:number;communication:number;feedback:string})[]};
function Board({user}:{user:User}){
  const {data,error,busy,act}=useDesk<BoardData>('board',{jobs:[],candidates:[]});
  const recruiter=user.role==='recruiter';
  const submit=(path:string,id?:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    if(fields.interview)fields.interview=new Date(String(fields.interview)).toISOString();
    if(await act(path,'POST',{id,...fields}))form.reset();
  };
  return <fieldset disabled={busy}><legend>{recruiter?'Hiring pipeline':'Your interviews'}</legend>
    {error&&<p role="alert">{error}</p>}
    {recruiter&&<>
      <form onSubmit={submit('jobs')}><label>Job title<input required name="title"/></label><button>Open job</button></form>
      {data.jobs.length>0&&<form onSubmit={submit('candidates')}><label>Job<select name="job">{data.jobs.map(j=><option key={j.id} value={j.id}>{j.title}</option>)}</select></label>
      <label>Applicant<input required name="candidate"/></label><button>Add applicant</button></form>}
      <p>{['applied','scheduled','evaluated','hired','declined'].map(s=>s+' '+data.candidates.filter(c=>c.stage===s).length).join(' / ')}</p>
    </>}
    {data.candidates.map(c=><article key={c.id}><h2>{c.candidate} / {c.title}</h2><strong>{c.stage}</strong>
      {c.interview&&<p>{new Date(c.interview).toLocaleString()}</p>}
      {c.feedback&&<p>Skill {c.skill}/5, communication {c.communication}/5. {c.feedback}</p>}
      {recruiter&&c.stage==='applied'&&<form onSubmit={submit('schedule',c.id)}><label>Reviewer account ID<input required name="reviewer"/></label>
        <label>Interview time<input type="datetime-local" required name="interview"/></label><button>Schedule</button></form>}
      {!recruiter&&c.stage==='scheduled'&&<form onSubmit={submit('evaluate',c.id)}>
        {['skill','communication'].map(key=><label key={key}>{key}<input type="number" required name={key} min="1" max="5"/></label>)}
        <label>Feedback<input required name="feedback"/></label><button>Record evaluation</button></form>}
      {recruiter&&c.stage==='evaluated'&&['hired','declined'].map(stage=><button key={stage} onClick={()=>act('decision','POST',{id:c.id,stage})}>Mark {stage}</button>)}
    </article>)}
  </fieldset>;
}
export default function AppScreen() {
  return <Workbench name="Hiring board" tone="#295761" layout="board">
    <OpsShell title="Recruitment Pipeline">{user=><Board user={user}/>}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
