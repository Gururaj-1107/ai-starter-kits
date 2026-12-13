import React,{useState} from 'react';
import {pilots} from './record-generator.mjs';

const names={'study-planner':'Assignment','grant-tracker':'Grant','hackathon-team':'Member',practice:'Problem',construction:'Project',recruitment:'Applicant',restaurant:'Order',placement:'Drive',freelance:'Invoice',warehouse:'Shipment',submission:'Submission',roadmap:'Skill',apartment:'Resident',fleet:'Vehicle',research:'Experiment',assets:'Asset',career:'Application'};
export const model=(id,label)=>({id,label,statuses:['Open','Done'],fields:[],create:true,update:true,remove:true});
const samples={text:'Example',date:'2026-01-01',boolean:true,decimal:1.5,integer:1,enum:'Low'};
const parts=value=>value.split(',');
export function RecordEditor({starter,s,edit,mobile}){
 const [search,find]=useState('');
 const models=s.models??[];
 const change=(index,data)=>edit({models:models.map((m,n)=>n===index?{...m,...data}:m)});
 const name=names[starter]??'Record';
 return <section className="arc-block">
 <h3>Saved records</h3>
 <p>Add a separate workspace with validated fields. Existing starter tables and workflows stay intact. Sign-in presets keep each account's records private.</p>
 {!models.length?<button onClick={()=>edit({entity:s.entity==='Example'?name:s.entity,models:[model('entries',name)]})}>Enable saved records</button>:<>
 {models.map((m,i)=>{
   const set=data=>change(i,data);
   const field=(j,data)=>set({fields:m.fields.map((f,k)=>j===k?{...f,...data}:f)});
   return <fieldset key={i}><legend>{i?m.label:s.entity}</legend>
    {i>0&&<><label>Entity label<input maxLength={40} value={m.label} onChange={e=>set({label:e.target.value})}/></label>
    <label>Each record belongs to<select value={m.parent??''} onChange={e=>set({parent:e.target.value||undefined,peer:undefined})}><option value="">No parent</option>
     {models.slice(0,i).map((p,k)=><option key={p.id} value={p.id}>{k?p.label:s.entity}</option>)}</select></label></>}
     {m.parent&&i>1&&<label>Join with a second entity<select value={m.peer??''} onChange={e=>set({peer:e.target.value||undefined})}><option value="">No join</option>{models.slice(0,i).filter(x=>x.id!==m.parent).map(p=><option key={p.id} value={p.id}>{p.id}</option>)}</select></label>}
    <label>Statuses separated by commas<input value={m.statuses.join(',')} onChange={e=>set({statuses:parts(e.target.value)})}/></label>
    <div className="arc-actions">{['create','update','remove'].map(key=><label className="arc-line" key={key}><input type="checkbox" checked={m[key]} onChange={()=>set({[key]:!m[key]})}/>{key}</label>)}</div>
    {m.fields.map((f,j)=><fieldset key={j}><legend>{f.id}</legend>
      <label>Column label<input maxLength={40} value={f.label} onChange={e=>field(j,{label:e.target.value})}/></label>
      <label>Data type<select value={f.type} onChange={e=>field(j,{type:e.target.value,sample:samples[e.target.value],values:e.target.value==='enum'?['Low','High']:undefined})}>
       {Object.keys(samples).map(k=><option key={k}>{k}</option>)}</select></label>
      {f.type==='enum'&&<label>Choices<input value={f.values.join(',')} onChange={e=>field(j,{values:parts(e.target.value),sample:parts(e.target.value)[0]})}/></label>}
      <label>Sample value{['boolean','enum'].includes(f.type)?<select value={String(f.sample)} onChange={e=>field(j,{sample:f.type==='boolean'?e.target.value==='true':e.target.value})}>
       {(f.values??['true','false']).map((x,k)=><option key={k}>{x}</option>)}</select>:<input type={['integer','decimal'].includes(f.type)?'number':f.type} value={f.sample??''} onChange={e=>field(j,{sample:!e.target.value?null:e.target.type==='number'?e.target.valueAsNumber:e.target.value})}/>}</label>
      <div className="arc-actions">{['required','visible','search','indexed','unique'].map(key=><label className="arc-line" key={key}><input type="checkbox" checked={!!f[key]} onChange={()=>field(j,{[key]:!f[key]})}/>{key}</label>)}</div>
      <button onClick={()=>set({fields:m.fields.filter((_,k)=>k!==j)})}>Remove draft field</button>
    </fieldset>)}
    <button disabled={m.fields.length>=6} onClick={()=>set({fields:[...m.fields,{id:'field_'+(Math.max(0,...m.fields.map(f=>Number(f.id.split('_')[1])||0))+1),type:'text',label:'Notes',required:false,search:true,visible:true,sample:'Example'}]})}>Add field</button>
    <p>GET {m.create&&'/ POST '} {m.update&&'/ PUT '} {m.remove&&'/ DELETE '} /api/records/{m.id} {m.parent&&' belongs to '+m.parent}</p>
   </fieldset>;
 })}
 {pilots.includes(starter)&&<button disabled={models.length>=4} onClick={()=>edit({models:[...models,model('related_'+models.length,'Related record')]})}>Add entity</button>}
 <div style={{overflow:'auto',maxWidth:mobile?300:'100%'}}><h4>Record preview</h4>
 <label>Search examples<input type="search" value={search} onChange={e=>find(e.target.value)}/></label>
 <table><thead><tr><th>{s.entity}</th><th>Status</th>{models[0].fields.filter(f=>f.visible).map(f=><th key={f.id}>{f.label}</th>)}</tr></thead>
 <tbody>{s.samples.filter(v=>[v,models[0].statuses[0],...models[0].fields.filter(f=>f.search).map(f=>f.sample)].join(' ').toLowerCase().includes(search.toLowerCase())).map((v,i)=><tr key={i}><td>{v}</td><td>{models[0].statuses[0]}</td>{models[0].fields.filter(f=>f.visible).map(f=><td key={f.id}>{String(f.sample??'')}</td>)}</tr>)}</tbody></table></div>
 </>}
 </section>;
}
