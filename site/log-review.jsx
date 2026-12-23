import React,{useState} from 'react';
import {diagnose} from './log-review.mjs';
export default function LogReview({runtime}){
 const [text,set]=useState('');
 const results=diagnose(text,runtime);
 return <details className="repair-tools"><summary>Diagnose terminal or build errors</summary>
 <p>Paste a short excerpt without credentials. Only matching categories enter the suggested prompts. Nothing is uploaded or executed.</p>
 <label>Local log excerpt<textarea value={text} maxLength={32000} rows={5} onChange={e=>set(e.target.value)}/></label>
 <button type="button" onClick={()=>set('')}>Clear log</button>
 {text&&!results.length&&<p role="status">Unrecognized output. Check the first failing command and its working directory.</p>}
 {results.map(r=><article key={r.title}><h3>Possible cause ? {r.title}</h3>
 <p>{r.action}</p><p>Review {r.files}. Verification command for a trusted copy <code>{r.check}</code></p>
 <label>Focused repair prompt<textarea readOnly rows={4} value={r.prompt} onFocus={e=>e.target.select()}/></label></article>)}
 </details>
}
