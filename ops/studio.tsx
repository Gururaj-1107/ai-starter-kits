import React from 'react';
import {createRoot} from 'react-dom/client';
import {OpsShell,type User} from './client';
import {useDesk} from '../local-workspace/desk';

type Row=Record<string,string>;
type Step=[role:string,route:string,label:string,fields:string[]];
export function mount(title:string,steps:Step[]){
  function Workspace({user}:{user:User}){
    const {data,error,act,busy}=useDesk<Record<string,Row[]>>('workspace',{});
    const submit=(path:string)=>async(e:React.FormEvent<HTMLFormElement>)=>{
      e.preventDefault();
      const form=e.currentTarget, body=Object.fromEntries(new FormData(form));
      if(body.deadline)body.deadline=new Date(String(body.deadline)).toISOString();
      if(await act(path,'POST',body))form.reset();
    };
    return <fieldset disabled={busy}>
      <legend>{user.role} workspace</legend>
      {error&&<p role="alert">{error}</p>}
      <button onClick={()=>location.reload()}>Refresh records</button>
      <div className="ops-grid">{steps.filter(s=>s[0]===user.role).map(([,route,label,fields])=>
        <section key={route}><h2>{label}</h2><form onSubmit={submit(route)}>
          {fields.map(field=>{
            const [name,source,caption]=field.split(':');
            return <label key={field}>{caption||name}
              {source&&data[source]?<select name={name} required><option value="">Select {name}</option>
                {data[source].map(row=><option key={row.id} value={row.id}>{row.title||row.name||row.id} / {row.status||row.id}</option>)}</select>:
                <input name={name} type={source||'text'} required step="any" maxLength={200}/>}</label>;
          })}
          <button>{label}</button></form></section>)}</div>
      {Object.entries(data).map(([key,rows])=><section key={key}><h2>{key} ({rows.length})</h2>
        {!rows.length&&<p>No entries yet.</p>}
        {rows.map((row,i)=><article key={i}>{Object.entries(row).map(([label,v])=><p key={label} style={{overflowWrap:'anywhere'}}><strong>{label}</strong> {String(v??'-')}</p>)}</article>)}
      </section>)}
    </fieldset>;
  }
  createRoot(document.getElementById('root')!).render(<OpsShell title={title}>{user=><Workspace user={user}/>}</OpsShell>);
}
