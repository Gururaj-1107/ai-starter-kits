import React,{useState,useEffect} from 'react';
import './board.css';

type Slot={id:number,name:string,closed:number};
type Group={id:number,title:string,day:string,capacity:number,shipped:number,slots:Slot[]};
type Call=(route:string,body?:object)=>Promise<Group[]>;
export type Spec={kind:string,title:string,summary:string,group:string,date:string,person:string,add:string,finish:string,done:string,samples:string[],accent:string};
export function Board({spec,request}:{spec:Spec,request:Call}){
 const [groups,set]=useState<Group[]>([]),[busy,wait]=useState(false),[error,warn]=useState('');
 const [term,filter]=useState('');
 const today=new Date().toISOString().slice(0,10);
 const single=['exchange','dispatch'].includes(spec.kind);
 async function send(path:string,body?:object,form?:HTMLFormElement){
  wait(true);warn('');
  try{set(await request(path,body));form?.reset()}catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 useEffect(()=>{void send('board')},[]);
 const submit=(path:string,extra={})=>(event:React.FormEvent<HTMLFormElement>)=>{
   event.preventDefault();const form=event.currentTarget;
   void send(path,{...Object.fromEntries(new FormData(form)),...extra},form);
 };
 return <main className="field-board" style={{'--tone':spec.accent} as React.CSSProperties}>
  <header><small>{spec.group.toUpperCase()} / WORKSPACE</small><h1>{spec.title}</h1><p>{spec.summary}</p>
   <button disabled={busy||groups.length>0} onClick={()=>send('demo',{})}>Load sample data</button>
  </header>
  <form onSubmit={submit('groups',single?{capacity:1}:{})}>
   <label>{spec.group}<input name="title" maxLength={90} required/></label>
   <label>{spec.date} (UTC)<input type="date" name="day" min={today} required/></label>
   {!single&&<label>Capacity<input type="number" name="capacity" min="1" max="500" required/></label>}
   <button disabled={busy}>Add {spec.group.toLowerCase()}</button>
  </form>
  {error&&<p role="alert">{error}</p>}
  <label>Filter records<input type="search" value={term} onChange={e=>filter(e.target.value)}/></label>
  <div className="board-grid">{groups.filter(g=>[g.title,...g.slots.map(s=>s.name)].join(' ').toLowerCase().includes(term.toLowerCase())).map(g=>{
   const active=g.slots.filter(s=>!s.closed);
   const used=spec.kind==='exchange'?active.length:g.slots.length;
   const expired=spec.kind==='rescue'&&g.day<today;
   return <article key={g.id}><h2>{g.title}</h2>
   <p>{spec.date} ? {g.day} ? {g.shipped?'Shipped':expired?'Expired':(g.capacity-used)+' available'}</p>
   <progress aria-label="Capacity used" max={g.capacity} value={used}/>
   {used<g.capacity&&!expired&&!g.shipped&&<form onSubmit={submit('assign',{group:g.id})}>
    <label>{spec.person}<input name="name" maxLength={90} required/></label><button disabled={busy}>{spec.add}</button>
   </form>}
   {g.slots.map(s=><p key={s.id}>{s.name} ? {s.closed?spec.done:<button disabled={busy||expired} onClick={()=>send('finish',{id:s.id})}>{spec.finish}</button>}</p>)}
   {spec.kind==='maintainer'&&!g.shipped?<button disabled={busy||!!active.length||!used} onClick={()=>send('ship',{id:g.id})}>Ship release</button>:null}
   </article>
  })}</div>
  {!groups.length&&!busy&&<p>Add a {spec.group.toLowerCase()} or load examples to start.</p>}
 </main>
}
