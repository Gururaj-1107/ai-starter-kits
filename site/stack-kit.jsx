import {Flow,hasFlow} from './flow19.jsx';
import Review from './review19.jsx';
import {ArchitectureFlow} from './architecture-flow.jsx';
import {Discussion} from './discussion.jsx';
import FirstRun from './first-run.jsx';
import {MobileExport,Journey,HealthGuide,CommandSteps} from './journey.jsx';
import {Sources} from './portable-review.jsx';
import {stampKit,suggest} from './portable.mjs';
import React, {useState} from 'react';
import {StackSample} from './stack-sample.jsx';
import {StackMarks} from './stack-marks';
import license from '../LICENSE?raw';
import {buildKit,commands,launch} from '../kits/export.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {siteHref,routeHref} from './routes.mjs';
import {ScreenshotPreview} from './screenshot-preview.jsx';
import './catalog-gallery.css';
import './setup-panel.css';

const sources=import.meta.glob('../kits/*/**/*.{py,txt,csv,html,java,xml,yaml,properties,sql,go,mod}',{query:'?raw',import:'default'});

export default function StackKit({inspired,kit,navigate,saved,setSaved,compared,setCompared}){
  const [estimate,showEstimate]=useState(null);
  async function loadEstimate(event){
    if(!event.currentTarget.open||estimate)return;
    try{
      const report=await (await fetch(siteHref('standalone-benchmark.json'))).json();
      showEstimate(report.rows.find(row=>row.id===kit.id)??false);
    }catch{showEstimate(false)}
  }
  const [retry,reload]=useState(0);
  const [manual,select]=useState(null);
  const favorite=saved.includes(kit.id);
  const comparing=compared.some(item=>item.starter.id===kit.id);
  function toggle(){
    const next=favorite?saved.filter(id=>id!==kit.id):[...saved,kit.id];
    setSaved(next);
    try{localStorage.setItem('starter-favorites',JSON.stringify(next))}catch{say('Saved for this tab only.')}
  }
  const [source,setSource]=useState(null);
  const [objective,setObjective]=useState('');
  React.useEffect(()=>{
    let active=true;
    const entries=kit.files.map(async file=>{
      const folder=['layout.py','dashboard.py'].includes(file)?'common':kit.id;
      return [kit.id+'/'+file,await sources['../kits/'+folder+'/'+file]()];
    });
    Promise.all(entries).then(rows=>{if(active)setSource(Object.fromEntries(rows));})
      .catch(()=>{if(active)setSource(false);});
    return ()=>{active=false;};
  },[kit.id,retry]);
  const read=path=>path==='LICENSE'?license:source?.[path];
  const [name,setName]=useState('');
  const [platform,setPlatform]=useState(()=>/Win/.test(navigator.platform)?'Windows':/Mac/.test(navigator.platform)?'macOS':'Linux');
  const win=platform==='Windows';
  const [index,selectTask]=useState(inspired?kit.tasks.length:0);
  const [custom,setCustom]=useState(inspired?[inspired.text,inspired.check]:['','']);
  const [notice,say]=useState('');
  const [copy,setCopy]=useState({});
  const available=new Map(kit.files.map(p=>[p,read(kit.id+'/'+p)??'']));
  const paths=manual??(kit.tasks[index]?.[2].split(', ')??suggest(available,custom.join(' ')));
  const task=manual===null&&kit.tasks[index]?kit.tasks[index]:[...(kit.tasks[index]??custom).slice(0,2),paths.join(', ')||'Review the source list before editing. No file was inferred.'];
  const steps=commands(kit,win);
  const presentation = {
    screenshot: 'previews/' + kit.id + '.webp',
    alt: kit.name + ' running with sample data',
    demo: kit.sample
  };
  let files,error;
  if(source===null)error='Loading source files...';else if(!source)error='Files unavailable. Reload to retry.';else try{files=buildKit(kit,read,name,task,objective);}catch(e){error=e.message;}
  async function download(){
    try{
      downloadArchive(archiveProject(await stampKit(kit,files)),kit.id+'-starter.zip');
      say('Download started. Extract the ZIP and open README.md.');
    }catch{say('Could not create the ZIP. Please reload and retry.');}
  }
  async function clipboard(text){
    try{await navigator.clipboard.writeText(text);setCopy({text,message:'Copied.'});}
    catch{setCopy({text,message:'Select the text and copy it manually.'});}
  }
  return <section className="configure starter-overview" aria-labelledby="starter-heading" onChange={()=>{say('');setCopy({});}}>
    <a className="back-to-catalog" href={routeHref('catalog')} onClick={navigate}><span aria-hidden="true">← </span>All starters</a>
    <div className="configuration-intro">
      <div className="configuration-summary">
        <h1 id="starter-heading" tabIndex={-1}>{kit.name}</h1>
        <div id="starter-technology" className="template-meta"><StackMarks stack={kit.stack}/></div>
        <p className="template-summary">{kit.description}</p>
        <div className="action-row">
          <button className="secondary" aria-pressed={favorite} onClick={toggle}>{favorite?'Remove favorite':'Favorite'}</button>
          <button className="secondary" aria-pressed={comparing} disabled={!comparing&&compared.length>=3}
           onClick={()=>setCompared(comparing?compared.filter(item=>item.starter.id!==kit.id):[...compared,{starter:kit,preset:'standalone'}])}>{comparing?'Remove comparison':'Compare'}</button>
        </div>
        <details><summary>Architecture and requirements</summary>
          <ArchitectureFlow kit={kit}/>
          <p>{kit.design}</p><p>Included workflow · {kit.workflow}</p>
          <p>Suggested additions · {kit.tasks.map(t=>t[0]).join(' · ')}</p><p>{kit.port?'Local browser':'Terminal'} → {kit.stack} → {kit.storage}</p>
          <p>{kit.runtime} · Single operator · No account required</p>
        </details>
        <StackSample id={kit.id} source={source}/>
      </div>
      <figure className="template-preview">
        {kit.example && !kit.preview ? <div className="kit-example"><strong>Example result</strong><code>{kit.example}</code><p>{kit.sample}</p></div> : <ScreenshotPreview template={{id:kit.id, name:kit.name, presentation}}/>}
      </figure>
    </div>
    <Journey trial={hasFlow(kit.id)} standalone name={kit.name} summary={kit.runtime}/>
    <Flow id={kit.id} apply={({text,checks})=>{
      if(custom.some(Boolean)&&!confirm('Replace your current custom task?'))return;
      select(null);selectTask(kit.tasks.length);setCustom([text,checks[0]]);
      const panel=document.querySelector('#kit-options details');panel.open=true;panel.scrollIntoView({block:'center'});
    }}/>
    <section id="kit-options"  className="configuration-steps kit-steps">
      <div className="configuration-controls">
        <h3>Download project</h3>
        <p>Use the sample as it is or customize one task below. The ZIP includes your source, setup instructions and AI handoff.</p>
        <label>Project name<input maxLength={80} value={name} placeholder={kit.name} onChange={e=>setName(e.target.value)}/></label>
        <details open={!!inspired}>
          <summary>Project goal and next task (optional)</summary>
          <label className="project-name">Project objective<input maxLength={240} placeholder={kit.description} value={objective} onChange={e=>setObjective(e.target.value)}/></label>
          <label>One task for your AI agent<select value={index} onChange={e=>{select(null);selectTask(Number(e.target.value))}}>
            {kit.tasks.map(([text],i)=><option key={text} value={i}>{text}</option>)}
            <option value={kit.tasks.length}>Write my own task</option>
          </select></label>
          {!kit.tasks[index]&&['Requested change','Acceptance check'].map((label,i)=><label key={label}>{label}
            <input maxLength={450} value={custom[i]} onChange={e=>{select(null);setCustom(custom.map((v,j)=>i===j?e.target.value:v))}}/></label>)}
          {files && <>
            <details><summary>Preview PROJECT.md</summary><pre className="guide">{files.get('PROJECT.md')}</pre></details>
            <details><summary>Review the remaining task</summary><pre className="guide">{files.get('prompts/task-1.md')}</pre></details>
          </>}
        </details>
        {!paths.length&&<p role="status">No clear file match. Review the source list before asking your agent.</p>}
        {files&&<Sources objective={task.slice(0,2).join(' ')} files={files} paths={paths} select={select} context={['FIRST_PROMPT.md','AGENTS.md','PROJECT.md','prompts/task-1.md'].map(path=>files.get(path)).join('\n')}/>}
        {source===false&&<button onClick={()=>{setSource(null);reload(retry+1)}}>Retry loading</button>}
        {error && <p role={source===null?'status':'alert'}>{error}</p>}
        {files&&<details><summary>Before you download</summary>
          <p>{files.size} files · {kit.stack} · {kit.storage}</p>
          <p>Included · {kit.description}</p><p>Still to build · {task[0]}</p><p>Check · {task[1]}</p>
        </details>}
        <div id="export19" className="action-row download-actions">
          <button className="primary download" disabled={!files} onClick={download}>Download project ZIP</button>
        </div>
        <p role="status">{notice}</p>
        {files && <details><summary>Included files ({files.size})</summary><pre className="guide">{[...files.keys()].join('\n')}</pre></details>}
      </div>
      <div className="export-panel run-commands">
        <h3 id="kit-run">Run locally</h3>
        <FirstRun key={kit.id} kit={kit} platform={platform} onPlatform={setPlatform}/>
        <p>Install <strong>{kit.runtime}</strong> and extract the ZIP. Open a terminal in the project folder.</p>
        {kit.runtime.startsWith('Python') && <label>Operating system<select value={win?'windows':'unix'} onChange={e=>setPlatform(e.target.value==='windows'?'Windows':/Mac/.test(navigator.platform)?'macOS':'Linux')}>
          <option value="windows">Windows PowerShell</option><option value="unix">macOS or Linux</option>
        </select></label>}
        <div className="command-block">
          <pre>{steps}</pre>
          <button onClick={()=>clipboard(steps)} aria-label="Copy commands">Copy</button>
          <span role="status">{copy.text===steps && copy.message}</span>
        </div>
        <CommandSteps commands={steps}/>
        {kit.port ? <p>Open <code>http://127.0.0.1:{kit.port}/</code> in your browser. Stop with Ctrl+C.</p> : <p>Read the verification result in your terminal.</p>}
      </div>
      <HealthGuide kit={kit} command={kit.runtime.startsWith('Python')?(win?'.venv\\Scripts\\python.exe verify.py':'.venv/bin/python verify.py'):'python verify.py'}/>
      <details className="kit-notes">
        <summary>Sample workflow and storage</summary>
        <p>{kit.sample}</p><ArchitectureFlow kit={kit}/>
          <p>{kit.design}</p>
        <p>Storage: {kit.storage}. Use PROJECT_MEMORY.md to resume in your editor. Reopen your folder or ZIP in Continue project to compare files and prepare your next task.</p>
      </details>
      <div className="starter-prompt">
        <h3 id="kit-prompt">Starter prompt</h3>
          <Review make={()=>files} blocked={!files} key={JSON.stringify([name,objective,task,!!files])} summary={kit.stack+' · '+kit.storage}/>
        <details onToggle={loadEstimate}>
          <summary>Compare estimated input tokens</summary>
          {estimate?<><p>Example for “{kit.tasks[0][0]}” using o200k_base. These are input sizes for the default example. Total agent usage depends on what the agent reads and generates.</p>
          <ul>
            <li>Short build-from-scratch brief without code · {estimate.scratch}</li>
            <li>Handoff plus all eligible source · {estimate.full}</li>
            <li>Handoff with file references only · {estimate.focused}</li>
            <li>Handoff plus selected files in full · {estimate.selected}</li><li>Handoff plus balanced excerpts · {estimate.sections} ({estimate.sectionReduction}% reduction vs all eligible source)</li>
          </ul></>:<p>{estimate===false?'Benchmark unavailable. Reopen to retry.':'Loading example…'}</p>}
          <a href={siteHref('standalone-benchmark.json')}>All standalone benchmark results</a>
        </details>
        <p>{launch}</p>
        <div className="action-row">
          <button className="primary" disabled={!files} onClick={()=>clipboard(launch)}>Copy prompt</button>
          <span role="status">{copy.text===launch && copy.message}</span>
        </div>
      </div>
    </section>
  <MobileExport name={kit.name}/>
  <Discussion target={'kit-'+kit.id} config={kit.id}/>
 </section>;
}
