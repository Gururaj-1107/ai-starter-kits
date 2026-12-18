import React, {useState} from 'react';
import {StackSample} from './stack-sample.jsx';
import {StackMarks} from './stack-marks';
import license from '../LICENSE?raw';
import {buildKit,commands,launch} from '../kits/export.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {routeHref} from './routes.mjs';
import {ScreenshotPreview} from './screenshot-preview.jsx';
import './catalog-gallery.css';
import './setup-panel.css';

const sources=import.meta.glob('../kits/*/**/*.{py,txt,csv,html,java,xml,yaml,properties,sql,go,mod}',{query:'?raw',import:'default'});

export default function StackKit({kit,navigate}){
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
  },[kit.id]);
  const read=path=>path==='LICENSE'?license:source[path];
  const [name,setName]=useState('');
  const [win,selectOS]=useState(()=>!/Mac|Linux/.test(navigator.platform));
  const [index,selectTask]=useState(0);
  const [custom,setCustom]=useState(['','']);
  const [notice,say]=useState('');
  const [copy,setCopy]=useState({});
  const task=kit.tasks[index]??[custom[0],custom[1],kit.tasks[0][2]];
  const steps=commands(kit,win);
  const presentation = {
    screenshot: 'previews/' + kit.id + '.webp',
    alt: kit.name + ' running with sample data',
    demo: kit.sample
  };
  let files,error;
  if(source===null)error='Loading source files...';else if(!source)error='Files unavailable. Reload to retry.';else try{files=buildKit(kit,read,name,task,objective);}catch(e){error=e.message;}
  function download(){
    try{
      downloadArchive(archiveProject(files),kit.id+'-starter.zip');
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
        <div className="template-meta"><StackMarks stack={kit.stack}/></div>
        <p className="template-summary">{kit.description}</p>
        <StackSample id={kit.id} source={source}/>
      </div>
      <figure className="template-preview">
        {kit.example ? <div className="kit-example"><strong>Example result</strong><code>{kit.example}</code><p>{kit.sample}</p></div> : <ScreenshotPreview template={{id:kit.id, name:kit.name, presentation}}/>}
      </figure>
    </div>
    <section id="kit-options" className="configuration-steps kit-steps">
      <div className="configuration-controls">
        <h3>Download project</h3>
        <label>Project name<input maxLength={80} value={name} placeholder={kit.name} onChange={e=>setName(e.target.value)}/></label>
        <details>
          <summary>Project goal and next task (optional)</summary>
          <label className="project-name">Project objective<input maxLength={240} placeholder={kit.description} value={objective} onChange={e=>setObjective(e.target.value)}/></label>
          <label>One task for your AI agent<select value={index} onChange={e=>selectTask(Number(e.target.value))}>
            {kit.tasks.map(([text],i)=><option key={text} value={i}>{text}</option>)}
            <option value={kit.tasks.length}>Write my own task</option>
          </select></label>
          {!kit.tasks[index]&&['Requested change','Acceptance check'].map((label,i)=><label key={label}>{label}
            <input maxLength={450} value={custom[i]} onChange={e=>setCustom(custom.map((v,j)=>i===j?e.target.value:v))}/></label>)}
          {files && <>
            <details><summary>Preview PROJECT.md</summary><pre className="guide">{files.get('PROJECT.md')}</pre></details>
            <details><summary>Review the remaining task</summary><pre className="guide">{files.get('prompts/task-1.md')}</pre></details>
          </>}
        </details>
        {error && <p role={source===null?'status':'alert'}>{error}</p>}
        <div className="action-row download-actions">
          <button className="primary download" disabled={!files} onClick={download}>Download project ZIP</button>
        </div>
        <p role="status">{notice}</p>
        {files && <details><summary>Included files ({files.size})</summary><pre className="guide">{[...files.keys()].join('\n')}</pre></details>}
      </div>
      <div className="export-panel run-commands">
        <h3>Run locally</h3>
        <p>Install <strong>{kit.runtime}</strong> and extract the ZIP. Open a terminal in the project folder.</p>
        {kit.runtime.startsWith('Python') && <label>Operating system<select value={win?'windows':'unix'} onChange={e=>selectOS(e.target.value==='windows')}>
          <option value="windows">Windows PowerShell</option><option value="unix">macOS or Linux</option>
        </select></label>}
        <div className="command-block">
          <pre>{steps}</pre>
          <button onClick={()=>clipboard(steps)} aria-label="Copy commands">Copy</button>
          <span role="status">{copy.text===steps && copy.message}</span>
        </div>
        {kit.port ? <p>Open <code>http://127.0.0.1:{kit.port}/</code> in your browser. Stop with Ctrl+C.</p> : <p>Read the verification result in your terminal.</p>}
      </div>
      <details className="kit-notes">
        <summary>Sample workflow and storage</summary>
        <p>{kit.sample}</p><p>{kit.design}</p>
        <p>Storage: {kit.storage}. Use PROJECT_MEMORY.md to resume in your editor. Studio import is available for React projects only.</p>
      </details>
      <div className="starter-prompt">
        <h3>Starter prompt</h3>
        <p>{launch}</p>
        <div className="action-row">
          <button className="primary" disabled={!files} onClick={()=>clipboard(launch)}>Copy prompt</button>
          <span role="status">{copy.text===launch && copy.message}</span>
        </div>
      </div>
    </section>
  </section>;
}
