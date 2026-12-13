import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Entry={id:string;title:string;summary:string;result:string|null;published:boolean;pending:boolean;rated:string;assigned:string};
function Board({user}:{user:User}){
  const {data,error,busy,act}=useDesk<Entry[]>('entries',[]);
  const post=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form))))form.reset();
  };
  return <fieldset disabled={busy}>
    {error&&<p role="alert">{error}</p>}
    {!data.length&&<p>No records yet.</p>}

    <p>One submission per team. Final score uses 60% impact and 40% craft.</p>
    {user.role==='team'&&<form onSubmit={post('entries')}>
      <label>Team project<input name="title" required/></label><label>Pitch<textarea name="summary" required/></label><button>Submit project</button>
    </form>}
    {data.map(e=><article key={e.id}><h2>{e.title}</h2><p>{e.summary}</p>
      <p>{e.published?'Published':'In review'} / {e.rated} of {e.assigned} scores / {e.result??'Pending'}</p>
      {!e.published&&user.role==='organizer'&&<>
        <form onSubmit={post('entries/'+e.id+'/assign')}><label>Judge account ID<input name="judge" required/></label><button>Assign judge</button></form>
        <button onClick={()=>void act('entries/'+e.id+'/publish','POST')}>Publish results</button></>}
      {user.role==='judge'&&e.pending&&<form onSubmit={post('entries/'+e.id+'/rate')}>
        {['impact','craft'].map(field=><label key={field}>{field} / 10<input type="number" min="0" max="10" required name={field}/></label>)}
        <button>Submit final score</button></form>}
    </article>)}
  </fieldset>;
}
export default function AppScreen() {
  return <Workbench name="Judging panel" tone="#532e7a" layout="ledger">
    <OpsShell title="Hackathon Judging Platform">{user=><Board user={user}/>}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
