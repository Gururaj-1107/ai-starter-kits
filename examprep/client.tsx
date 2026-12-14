import React from 'react';
import {createRoot} from 'react-dom/client';
import {Workbench} from '../ops/workbench';
import {Desk,useDesk} from '../local-workspace/desk';

type Item={id:number,title:string,exam:string,review:string,score:number|null};
type Entry={id:number,day:string,topic:number,score:number};
function Planner(){
  const {data,busy,error,act}=useDesk<{topics:Item[],attempts:Entry[]}>('examprep',{topics:[],attempts:[]});
  const save=(route:string,id?:number)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(route,'POST',{...Object.fromEntries(new FormData(form)),id}))form.reset();
  };
  return <Desk title="Exam Preparation Planner" description="Record practice scores, highlight weak topics and space reviews ahead of the exam date." busy={busy} error={error} loadDemo={()=>act('demo','POST')}>
    <form onSubmit={save('topics')}>
      <label>Topic<input name="title" required/></label>
      <label>Exam date<input name="exam" type="date" required/></label>
      <button disabled={busy}>Plan topic</button>
    </form>
    {data.topics.map(item=><section key={item.id}>
      <h2>{item.title} / Exam {item.exam}</h2>
      <p>{item.score===null?'Untested':item.score<60?'Needs practice':'Keep reviewing'} / Review {item.review}</p>
      <form onSubmit={save('attempts',item.id)}>
        <label>Score (%)<input required type="number" min="0" max="100" name="score"/></label>
        <button disabled={busy}>Record practice</button>
      </form>
      <ol>{data.attempts.filter(entry=>entry.topic===item.id).map(entry=><li key={entry.id}>{entry.day} / {entry.score }%</li>)}</ol>
    </section>)}
  </Desk>;
}

export default function AppScreen(){
  return <Workbench name="Exam Preparation Planner" tone="#a33054" layout="agenda"><Planner/></Workbench>;
}
createRoot(document.getElementById('root')!).render(<AppScreen />);
