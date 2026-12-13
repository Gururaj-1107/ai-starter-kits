import React,{useState} from 'react';
import {parseProjectBrief} from '../catalog/recommend-project.mjs';

export default function BriefImport({write,brief}){
 const [rows,set]=useState([]),[note,status]=useState(''),[busy,loading]=useState(false);
 const picked=rows.filter(r=>r.use);
 const result=picked.map(r=>r.text).join('\n');
 async function read(event){
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  loading(true);set([]);status('Reading locally...');
  try{
   if(!/\.(md|txt|pdf)$/i.test(file.name)||file.size>10485760)throw Error('Choose a TXT, MD or PDF up to 10 MB.');
   const text=/\.pdf$/i.test(file.name)?(await (await import('../ai-workspace/pdf.ts')).readPdf(file)).join('\n'):await file.text();
   if(!text.trim()||text.includes('\0')||text.length>100000)throw Error('Choose readable text up to 100,000 characters.');
   const {requirements}=parseProjectBrief(text.replace(/^#+\s*/gm,''));
   if(!requirements.length||requirements.length>500)throw Error('Choose a section with 1 to 500 statements.');
   set(requirements.map((text,i)=>({text,use:i<24&&text.length<=500})));
   status('Review the selection before replacing your description. Remove private details.');
  }catch(e){status(e.message)}finally{loading(false)}
 }
 return <details><summary>Import a brief from TXT, Markdown or PDF</summary>
 <label>Local document<input type="file" accept=".txt,.md,.pdf" disabled={busy} onChange={read}/></label>
 <p role="status">{note}</p>
 {!!rows.length&&<>
 <button onClick={()=>set(rows.map(row=>({...row,use:false})))}>Clear selection</button>
 <div style={{maxHeight:'20rem',overflow:'auto'}}>{rows.map((row,i)=>{
 const change=patch=>set(rows.map((r,k)=>k===i?{...r,...patch}:r));
 return <div key={i}><label><input type="checkbox" checked={row.use} onChange={e=>change({use:e.target.checked})}/> Include statement {i+1} ({row.text.length}/500)</label>
 <textarea aria-label={'Statement '+(i+1)} value={row.text} onChange={e=>change({text:e.target.value})}/></div>
 })}</div>
 <p>{picked.length}/24 selected ? {result.length}/4500 characters</p>
 <button disabled={!picked.length||picked.length>24||result.length>4500||picked.some(r=>!r.text.trim()||r.text.length>500)}
 onClick={()=>{write(result);set([]);status('Selection copied to the description.')}}>{brief?'Replace description':'Use selection'}</button>
 </>}</details>
}
