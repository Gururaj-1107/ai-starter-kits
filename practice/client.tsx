import { Workbench } from '../ops/workbench';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Desk,useDesk} from '../local-workspace/desk';

type State={problems:{id:number;title:string;topic:string;difficulty:string;revision:string;due:number}[];
  weak:{topic:string;misses:number;tries:number}[];attempts:{id:number;recorded:string;problem:number;result:string}[]};
function App(){
  const {data,error,busy,act}=useDesk<State>('desk',{problems:[],attempts:[],weak:[]});
  const submit=(route:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const form=e.currentTarget;
    if(await act(route,'POST',Object.fromEntries(new FormData(form))))form.reset();
  };
  return <Desk title="Coding Practice Journal" description="Log your attempts. Revisit misses tomorrow and solved problems in seven days." error={error} busy={busy} loadDemo={()=>act('demo','POST')}>
    <fieldset disabled={busy}><legend>Problem collection</legend>
      <form onSubmit={submit('problems')}><label>Title<input name="title" required/></label>
      <label>Topic<input name="topic" required/></label><label>Difficulty<select name="difficulty"><option>easy</option><option>medium</option><option>hard</option></select></label>
      <button>Add problem</button></form>
      <details><summary>Transfer problems</summary><a href="/api/problems.csv">Download problems CSV</a>
      <form onSubmit={submit('import')}><label>Paste up to 100 simple CSV rows. Avoid quotes and commas within cells. Existing titles are skipped.
        <textarea name="csv" required defaultValue="title,topic,difficulty"/></label><button>Import problems</button></form></details>
      {data.problems.map(p=><article key={p.id}><h2>{p.title}</h2><p>{p.topic} / {p.difficulty} / {p.due?'Review today':p.revision||'Unattempted'}</p>
        {['solved','retry'].map(result=><button key={result} onClick={()=>act('attempts','POST',{id:p.id,result})}>{result}</button>)}
        <ul>{data.attempts.filter(a=>a.problem===p.id).map(a=><li key={a.id}>{a.recorded} UTC / {a.result}</li>)}</ul></article>)}
    </fieldset>
    <h2>Topics to revisit</h2>{data.weak.map(w=><p key={w.topic}>{w.topic} / {w.misses} misses in {w.tries} attempts</p>)}
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Practice log" tone="#2b4667" layout="journal">
    <App/>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
