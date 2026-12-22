import React,{useState} from 'react';
import {compareRuns,summarize,worksheet} from './evidence.mjs';
import {downloadArchive} from './archive.mjs';
import {siteHref} from './routes.mjs';

function ContextReport(){
  const [cases,setCases]=useState([]),[status,setStatus]=useState('');
  const [budget,limit]=useState(''),[query,search]=useState(''),[misses,filter]=useState(false);
  const url=siteHref('context-benchmark.json');
  async function load(){
    setStatus('Loading cases...');
    try{
      const response=await fetch(url,{credentials:'omit'});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!Array.isArray(data.cases)||!data.cases.length)throw Error();
      setCases(data.cases);setStatus('');
    }catch{setStatus('Cases are unavailable. Check your connection and retry.')}
  }
  const rows=cases.filter(r=>(!budget||String(r.budget)===budget)&&(!misses||r.missing.length)
    &&(r.id+' '+r.task).toLowerCase().includes(query.trim().toLowerCase()));
  const stats=summarize(rows);
  return <section className="arc-block">
    <h2>Context selection benchmark</h2>
    <p>50 synthetic tasks, each with three budget and wording combinations. We compare the estimated input for selected excerpts with all eligible text. File coverage counts expected paths. These tests run without an AI agent.</p>
    <div className="arc-actions">
      {!cases.length&&<button onClick={load} disabled={status==='Loading cases...'}>Explore benchmark cases</button>}
      <a href={url} download>Download benchmark JSON</a>
    </div>
    {status&&<p role="status">{status}</p>}
    {!!cases.length&&<>
      <div className="arc-grid">
        <label>Find a task or preset<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
        <label>Input budget<select value={budget} onChange={e=>limit(e.target.value)}>
          <option value="">All budgets</option>{[2000,3000,4000].map(b=><option key={b}>{b}</option>)}
        </select></label>
        <label className="arc-line"><input type="checkbox" checked={misses} onChange={e=>filter(e.target.checked)}/>Missing expected files only</label>
      </div>
      <p role="status">{stats?rows.length+' cases / '+stats.within+' within budget / '+stats.coverage+'% file coverage / '+stats.median+'% median estimated input reduction':'No matching cases. Try a different task or budget.'}</p>
      <div className="case-results">{rows.map(r=><details key={r.id+r.task+r.budget}>
        <summary>{r.task} / {r.id} / {r.budget}</summary>
        <p>Estimated tokens for selected excerpts {r.auto}, manual selection {r.manualTokens}, full context {r.full}.</p>
        <p>Selected files<br/>{r.paths.join(', ')||'None'}</p>
        <p>Missing expected files<br/>{r.missing.join(', ')||'None'}</p>
      </details>)}</div>
    </>}
  </section>;
}

export default function Dashboard(){
  const [result,show]=useState(null),[error,warn]=useState('');
  async function read(e){
    const file=e.target.files[0];e.target.value='';
    show(null);warn('');
    if(!file)return;
    try{
      if(file.size>65536)throw Error('Choose a report up to 64 KiB.');
      show(compareRuns(await file.text()));
    }catch(err){warn(err.message)}
  }
  return <>
    <ContextReport/>
    <section className="arc-block">
      <h2>Compare reported agent usage</h2>
      <p>Run the same task from scratch, with a starter, with its focused handoff with a resumed handoff and with a failed check followed by repair. Use the same failure scenario for every repair run. Legacy four-mode groups still work separately. Include all turns, retries and prior work toward the task in each total. Keep model, tools, environment and checks fixed.</p>
      <p>Use one row per mode and one shared ID per group. Enter true for passed checks. Input includes cached tokens. Leave cached blank if unknown. Use whole numbers and omit commas inside fields. Use anonymous labels only.</p>
      <button onClick={()=>downloadArchive(worksheet,'usage-worksheet.csv','text/csv')}>Download blank worksheet</button>
      <label>Import usage CSV or JSON locally<input type="file" accept=".csv,.json" onChange={read}/></label>
      {error&&<p role="alert">{error}</p>}
      {result&&<>
        <p role="status">{result.groups} matched group{result.groups===1?null:"s"}. User-reported input plus output across successful runs. Missing usage is excluded. Reports are unverified.</p>
        <div className="arc-grid">{result.metrics.map(r=><article className="arc-block" key={r.mode}>
          <h3>{r.mode}</h3>
          <strong>{r.total} tokens</strong> ({r.change}% vs scratch)
          <p>{r.input} input / {r.output} output<br/>Cached input {r.cached??'unknown'}<br/>{r.retries} retries / {r.seconds} seconds</p>
        </article>)}</div>
        <button onClick={()=>show(null)}>Clear comparison</button>
      </>}
    </section>
  </>;
}
