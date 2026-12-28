import {ProjectStart} from './first-task.jsx';
import Sprint from './team-sprint.jsx';
import {Team} from './studio.jsx';
import React,{useState,useEffect} from 'react';
import {compareUsage,usageExample} from './usage.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {blueprintMarkdown,blueprintPath} from './architect.mjs';

function Explorer({graph}){
  const [mode,setMode]=useState('System');
  const [selected,select]=useState(0);
  const nodes=graph[mode];
  const node=nodes[selected]??nodes[0];
  const flow=mode==='Requests'?['Browser',node?.name,'Handler','Response']:mode==='Database'?[node?.name,...node?.links??[]]:nodes.map(n=>n.name);
  return <section className="arc-block">
    <h3>Architecture explorer</h3>
    <p>Inspect the starter before editing it. The map uses static routes and SQL migrations in your export. Runtime-generated routes and tables may be missing.</p>
    <div className="arc-actions">{Object.keys(graph).map(name=><button key={name} aria-pressed={mode===name} onClick={()=>{select(0);setMode(name);}}>{name}</button>)}</div>
    {!node?<p>No static entries detected.</p>:<>
      <div className="arc-diagram">
        <svg role="img" aria-label={flow.join(' to ')} width={Math.max(1,flow.length)*170} height="76">
        {flow.map((label,i)=><g key={i} transform={'translate('+170*i+' 6)'}>
          <rect width="150" height="57" rx="12" fill={(mode==='System'?i===selected:i===0)?'#452ca7':'#ebe7fd'}/>
          <text x="75" y="33" textAnchor="middle" fill={(mode==='System'?i===selected:i===0)?'white':'#332177'} fontSize="12">{label.length>21?label.slice(0,19)+'..':label}</text>
          {i<flow.length-1&&<path d="M150 28h18l-5-5m5 5-5 5" stroke="#5848a3" fill="none"/>}
        </g>)}</svg>
      </div>
      <div className="arc-grid"><div className="arc-nodes">{nodes.map((item,i)=><button key={i} aria-label={'Inspect '+item.name} aria-pressed={i===selected} onClick={()=>select(i)}>{item.name}</button>)}</div>
      <div><strong>{node.name}</strong>
        {Object.entries({'Files':node.files,'Tests':node.tests,'Imports':node.dependencies,'References':node.links}).map(([name,values])=>values?.length?
          <p key={name}>{name}<br/><code>{values.join(', ')}</code></p>:null)}
      </div></div>
    </>}
  </section>;
}

function Usage(){
  const [out,setOut]=useState('');
  return <details className="arc-block"><summary>Compare recorded agent usage</summary>
    <p>Use the same task, model, agent, environment and checks for both runs. Import token counts only from your tool's reports. Everything stays in this tab.</p>
    <pre>{usageExample}</pre>
    <label>Usage JSON or CSV<input type="file" accept=".csv,.json" onChange={async e=>{
      const file=e.target.files?.[0];if(!file)return;
      try{
        if(file.size>65536)throw new Error('Choose a report under 64 KiB.');
        setOut(compareUsage(await file.text()));
      }catch(error){setOut(error.message);}
    }}/></label><p role="status">{out}</p>
  </details>;
}

export function Review({result,resolved,onSave}){
  const {plan,guide,files,tasks,graph}=result;
  const [selected,set]=useState(0);
  const [count,setCount]=useState(null);
  const [budget,setBudget]=useState(2000);
  const [confirmed,confirm]=useState(false);
  const prompt='prompts/task-'+(selected+1)+'.md';
  const handoff=new Map([[guide,files.get(guide)],...(files.has(prompt)?[[prompt,files.get(prompt)]]:[])]);
  const text=[...handoff.values()].map(t=>t.trimEnd()).join('\n\n');
  useEffect(()=>{
    let active=true;
    setCount(null);
    import('./tokenizer.mjs').then(({inputTokens})=>{if(active)setCount(inputTokens(text));}).catch(()=>{if(active)setCount('unavailable');});
    return ()=>{active=false;};
  },[text]);
  const download=(path,name,type)=>downloadArchive(files.get(path),plan.slug+name,type);
  return <>
    <div className="arc-block"><h3>{plan.name}</h3><code>{plan.configuration}</code>
      <p>{files.size} files including a runnable starter, setup instructions, architecture, blueprint and implementation plan.</p>
      <div className="arc-actions">
        <button onClick={()=>download(blueprintPath,'.blueprint.json','application/json')}>Download blueprint JSON</button>
        <button onClick={()=>downloadArchive(blueprintMarkdown(plan,resolved),plan.slug+'.md','text/markdown')}>Download Markdown</button>
        <button onClick={()=>onSave(plan)}>Take blueprint to workspace</button>
      </div>
      <p>Downloads and saved plans include the reviewed requirements and project details. Remove private information before sharing. Saving online is optional.</p>
    </div>
    <ProjectStart files={files} guide={guide} path={files.has(prompt)?prompt:null} blocked={!!tasks[selected]?.prerequisites.length}/>
    <details className="arc-block"><summary>Files changed from the preset</summary><ul>{[...new Set([...result.changed,'project.json'])].sort().map(p=><li key={p}>{p}</li>)}</ul></details>
    <Explorer graph={graph}/>
    {result.changed.filter(p=>p.includes('/records.')||p.endsWith('/client.tsx')).map(p=><details key={p} className="arc-block"><summary>Preview {p}</summary><pre style={{overflow:'auto'}}>{result.files.get(p)}</pre></details>)}
    <Team key={result.manifest.planId} result={result}/>
    <Sprint result={result}/>
    <div className="arc-block"><h3>AI handoff</h3>
      {!tasks.length?<p>No new tasks. Only the project guide will be included.</p>:<label>Preview one task<select value={selected} onChange={e=>set(Number(e.target.value))}>
        {tasks.map((t,i)=><option key={t.id} value={i}>{i+1}. {t.text}</option>)}</select></label>}
      {tasks[selected]?.prerequisites.length>0&&<p>Complete {tasks[selected].prerequisites.join(', ')} first.</p>}
      <div className="arc-grid"><label>Target input budget<select value={budget} onChange={e=>setBudget(Number(e.target.value))}>{[500,1000,2000,4000,8000,16000].map(n=><option key={n}>{n}</option>)}</select></label>
        <p aria-live="polite">Estimated input <strong>{count??'calculating'}</strong> tokens {count>budget?' / over budget':''}<br/>o200k_base, guide and selected prompt only. Actual agent usage varies.</p>
      </div>
      <details><summary>Compare task input</summary><p>Includes {guide} and {files.has(prompt)?prompt:'no prompt'}. Other prompts and source text are excluded.</p>
        <p>Excluded files / {[...files.keys()].filter(k=>!handoff.has(k)).join(', ')}</p></details>
      <details><summary>Read {guide} and selected prompt</summary><pre>{text}</pre></details>
      <button disabled={!!tasks[selected]?.prerequisites.length||count>budget} onClick={()=>downloadArchive(archiveProject(handoff),plan.slug+'-handoff.zip')}>Download selected handoff</button>
    </div>
    <section className="arc-block"><h3>Input comparison</h3>
      <p>Compare this task with the full eligible source. Estimates exclude model output, retries and tool calls.</p>
      <TokenMeter files={files} text={text}/>
    </section>
    <Usage/>
    <div className="arc-block"><label className="arc-line"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>I reviewed the scope, remaining tasks and agent instructions.</label>
    <button className="primary" disabled={!confirmed} onClick={()=>downloadArchive(archiveProject(files),plan.slug+'.zip')}>Download planned project</button></div>
  </>;
}

function TokenMeter({files,text}){
  const [metrics,set]=useState(null);
  useEffect(()=>{
    let active=true;
    set(null);
    Promise.all([import('./tokenizer.mjs'),import('./resume-handoff.mjs')]).then(([{inputTokens},{excerptPaths}])=>{
      if(!active)return;
      const selected=inputTokens(text);
      set({selected,full:selected+excerptPaths(files).reduce((sum,path)=>sum+inputTokens(files.get(path)),0)});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[files,text]);
  if(!metrics)return <p>Waiting for the local tokenizer.</p>;
  return <><meter min={0} max={metrics.full} value={metrics.selected} aria-label="Selected portion of input"/>
    <p>{metrics.full-metrics.selected} excluded / {metrics.selected} selected / {metrics.full} with eligible source. {Math.round(100*(1-metrics.selected/metrics.full))}% less supplied text.</p></>;
}
