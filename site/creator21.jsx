import React,{useState} from 'react';
import {categories,correction} from '../community/review21.mjs';
import './creator21.css';

export function Filters({labels,filter,set,items}){
 const change=patch=>set({...filter,...patch});
 return <div className="creator21">
 <div className="review-tools">
 <label>Find a submission<input type="search" value={filter.q} onChange={e=>change({q:e.target.value})}/></label>
 <label>Review status<select value={filter.state} onChange={e=>change({state:e.target.value})}><option value="">All statuses</option>
 {Object.entries(labels).map(([v,label])=><option key={v} value={v}>{label} ({items.filter(i=>i.status===v).length})</option>)}</select></label>
 <label>Order by<select value={filter.sort} onChange={e=>change({sort:e.target.value})}><option value="recent">Latest activity</option><option value="name">Title</option><option value="old">Oldest activity</option></select></label>
 <button className="secondary" onClick={()=>set({q:'',state:'',sort:'recent'})}>Clear filters</button>
 </div></div>
}
export function results(items,{q,state,sort}){
 return items.filter(i=>(!state||i.status===state)&&(i.title+' '+i.slug).toLowerCase().includes(q.toLowerCase().trim()))
 .sort((a,b)=>sort==='name'?a.title.localeCompare(b.title):(b.updatedAt-a.updatedAt)*(sort==='old'?-1:1));
}
export function Activity({item,admin}){
 const days={draft:7,changes_requested:30}[item.status];
 const count=item.issues.filter(i=>!i.resolved).length;
 const action={draft:'Finish uploading',pending:admin?'Review submission':'Awaiting reviewer',published:'View decision',changes_requested:'Respond to feedback',withdrawn:'View history',rejected:'Read decision'};
 return <div className="creator21"><strong>{action[item.status]}</strong>
 <p>Round {item.round} · {new Date(item.updatedAt).toLocaleDateString()}{count>0&&<> · {count} open</>}</p>
 {days&&<small>Revise before {new Date(item.updatedAt+days*86400000).toLocaleString()} to avoid expiry.</small>}</div>
}
export function Timeline({detail,labels}){
 const s=detail.submission;
 const [selected,choose]=useState([]),[message,say]=useState('');
 const chosen=s.issues.filter(i=>selected.includes(i.id));
 return <section className="creator21">
 <details><summary>Submission timeline · Round {s.round}</summary>
 <ol>{detail.events.map((e,i)=><li key={i}>{labels[e.outcome]} · {new Date(e.occurred).toLocaleString()} · Round {e.round} {e.digest?.slice(0,10)}
 {e.issues.map(x=><p key={x.id}>{x.description} · {x.resolved?'Confirmed':x.reply?'Answered':'Open'} {x.reply}</p>)}</li>)}
 <li>Created · {new Date(s.createdAt).toLocaleString()}</li></ol></details>
 {s.issues.length>0&&<><h3>Review checklist</h3>
 {s.issues.map(i=><article key={i.id}><label><input type="checkbox" checked={selected.includes(i.id)} onChange={e=>{say('');choose(e.target.checked?[...selected,i.id]:selected.filter(x=>x!==i.id))}}/> {i.category} · {i.blocking?'Blocking':'Suggestion'} · {i.resolved?'Confirmed':i.reply?'Awaiting confirmation':'Open'}</label>
 <h4>{i.description}</h4><code>{i.path}</code><p>Expected result — {i.expected}</p>
 {i.reply&&<p>Creator response — {i.reply}</p>}</article>)}
 <p>Select issues to prepare a focused task. Check the text for private information before sharing it.</p>
 {!!chosen.length&&<><pre>{correction(chosen)}</pre><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(correction(chosen));say('Correction prompt copied.')}catch{say('Select the text above to copy it manually.')}}}>Copy correction prompt</button><span role="status">{message}</span></>}</>}
 </section>
}
export function IssueEditor({value,set}){
 const patch=(index,data)=>set(value.map((v,i)=>index===i?{...v,...data}:v));
 return <div className="creator21">{value.map((v,index)=><article key={index}>
 <label>Issue category<select value={v.category} onChange={e=>patch(index,{category:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label><input type="checkbox" checked={v.blocking} onChange={e=>patch(index,{blocking:e.target.checked})}/> Block publication until fixed</label>
 {Object.entries({description:'Problem',path:'Affected file (optional)',expected:'Expected result'}).map(([key,label])=><label key={key}>{label}<input required={key!=='path'} maxLength={key==='path'?140:350} value={v[key]} onChange={e=>patch(index,{[key]:e.target.value})}/></label>)}
 <button type="button" className="secondary" onClick={()=>set(value.filter(x=>x!==v))}>Remove issue</button></article>)}
 <button type="button" className="secondary" disabled={value.length>=10} onClick={()=>set([...value,{category:categories[0],path:'',description:'',expected:'',blocking:true}])}>Add review issue</button></div>
}
