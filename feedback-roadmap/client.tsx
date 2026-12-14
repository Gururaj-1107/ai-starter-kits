import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Item={id:string;title:string;stage:string;votes:number;voted:boolean};
function Board({user}:{user:User}){
  const {data,busy,error,act}=useDesk<Item[]>('ideas',[]);
  const admin=user.role==='maintainer';
  const submit=(path:string)=>async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const form=event.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form)))) form.reset();
  };
  return <section>
    {error && <p role="alert">{error}</p>}
    {<form onSubmit={submit('ideas')}>
      <label>Suggest a feature<input required name="title" /></label><button disabled={busy}>Submit</button>
    </form>}
    {!data.length && <p>No entries yet.</p>}
    {data.map(item=><article key={item.id}>
    <h3>{item.title}</h3><p>{item.stage} / {item.votes} votes</p>
    {item.stage!=='shipped' && <>
      <button disabled={busy||item.voted} onClick={()=>void act('ideas/'+item.id+'/vote','POST')}>{item.voted?'Voted':'Vote'}</button>
      {admin && <button disabled={busy} onClick={()=>void act('ideas/'+item.id+'/advance','POST',{stage:item.stage})}>Advance stage</button>}</>}
    </article>)}
  </section>;
}
export default function AppScreen() {
  return <Workbench name="Product board" tone="#4950a3" layout="board">
    <OpsShell title="Customer Feedback Roadmap">{user=><Board user={user}/>}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
