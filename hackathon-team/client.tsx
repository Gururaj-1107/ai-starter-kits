import { Workbench } from '../ops/workbench';
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';

type Board={
  people:{id:number;name:string;skills:string;role:string;team:number}[];
  teams:{id:number;name:string}[];
  goals:{id:number;title:string;team:number;done:number}[];
};
function Manager(){
  const {data,busy,error,act}=useDesk<Board>('board',{people:[],teams:[],goals:[]});
  const [skill,filter]=useState('');
  const submit=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(path,'POST',Object.fromEntries(new FormData(form)))) form.reset();
  };
  return <Desk title="Hackathon Team Manager" description="Organizer workspace on this computer. Reassigning someone replaces their role."
    busy={busy} error={error} loadDemo={()=>void act('demo','POST')}>
    <section><h2>Roster</h2>
      <form onSubmit={submit('teams')}><label>Team name<input name="name" required/></label><button>Create team</button></form>
      <form onSubmit={submit('people')}><label>Participant<input name="name" required/></label>
        <label>Skills<input name="skills" required/></label><button>Add participant</button></form>
      <label>Find a skill<input type="search" value={skill} onChange={e=>filter(e.target.value)}/></label>
      {data.people.filter(p=>p.skills.toLowerCase().includes(skill.trim().toLowerCase())).map(p=>
        <article key={p.id}><h3>{p.name}</h3><p>{p.skills}</p>
          {!!data.teams.length && <form onSubmit={submit('assign')}>
            <input type="hidden" name="person" value={p.id}/>
            <label>Team<select name="team">{data.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            <label>Role<input name="role" required/></label><button>Assign</button>
          </form>}
        </article>)}
    </section>
    {data.teams.map(t=><section key={t.id}><h2>{t.name}</h2>
      {data.people.filter(p=>p.team===t.id).map(p=><p key={p.id}>{p.name} / {p.role}</p>)}
      <form onSubmit={submit('goals')}><input type="hidden" name="team" value={t.id}/>
        <label>Milestone<input name="title" required/></label><button>Add milestone</button></form>
      {data.goals.filter(g=>g.team===t.id).map(g=><p key={g.id}>{g.title} {g.done?'Complete':
        <button disabled={busy} onClick={()=>void act('complete','POST',{id:g.id})}>Mark complete</button>}</p>)}
    </section>)}
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Team room" tone="#5a389b" layout="board">
    <Manager/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
