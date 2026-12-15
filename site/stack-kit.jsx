import React, {useState} from 'react';
import license from '../LICENSE?raw';
import {buildKit,commands,launch} from '../kits/export.mjs';
import {archiveProject,downloadArchive} from './archive.mjs';
import {routeHref,siteHref} from './routes.mjs';
import './catalog-gallery.css';
import './setup-panel.css';

const sources=import.meta.glob(['../kits/solar/*.{py,txt,csv}','../kits/solar/templates/*.html','../kits/charge/*.java'],{query:'?raw',import:'default',eager:true});
const read=path=>path==='LICENSE'?license:sources['../kits/'+path];

export default function StackKit({kit,navigate}){
  const [name,setName]=useState('');
  const [win,selectOS]=useState(true);
  const [index,selectTask]=useState(0);
  const [custom,setCustom]=useState(['','']);
  const [notice,say]=useState('');
  const [copy,setCopy]=useState('');
  const task=kit.tasks[index]??[custom[0],custom[1],kit.tasks[0][2]];
  const steps=commands(kit,win);
  const dialog=React.useRef(null);
  let files,error;
  try{files=buildKit(kit,read,name,task);}catch(e){error=e.message;}
  function download(){
    try{
      downloadArchive(archiveProject(files),kit.id+'-starter.zip');
      say('Download started. Extract the ZIP and open README.md.');
    }catch{say('Could not create the ZIP. Please reload and retry.');}
  }
  async function clipboard(text){
    try{await navigator.clipboard.writeText(text);setCopy(text===launch?'Prompt copied.':'Commands copied.');}
    catch{setCopy('Select the text and copy it manually.');}
  }
  return <section className="configure" aria-labelledby="starter-heading" onChange={()=>{say('');setCopy('');}}>
    <a href={routeHref('catalog')} onClick={navigate}>Back to catalog</a>
    <div className="configuration-intro">
      <div className="configuration-summary">
        <h1 id="starter-heading" tabIndex={-1}>{kit.name}</h1>
        <strong>{kit.stack}</strong>
        <p className="template-summary">{kit.description}</p>
        <div className="detail-actions"><a className="primary" href="#kit-options">Customize download</a></div>
      </div>
      <figure className="template-preview">
        <button className="catalog-gallery-media" onClick={()=>dialog.current.showModal()} aria-label="Enlarge running app screenshot">
          <img src={siteHref('previews/'+kit.id+'.webp')} alt={kit.name+' running with sample data'}/>
        </button>
        <dialog ref={dialog} className="screenshot-dialog"><button onClick={()=>dialog.current.close()}>Close screenshot</button>
          <img src={siteHref('previews/'+kit.id+'.webp')} alt={kit.name+' sample workflow'}/></dialog>
      </figure>
    </div>
    <section id="kit-options" className="configuration-steps">
      <div className="configuration-controls">
        <h3>Customize download</h3>
        <label className="project-name">Project name<input maxLength={80} value={name} placeholder={kit.name} onChange={e=>setName(e.target.value)}/></label>
        <label>One task for your AI agent<select value={index} onChange={e=>selectTask(Number(e.target.value))}>
          {kit.tasks.map(([text],i)=><option key={text} value={i}>{text}</option>)}
          <option value={kit.tasks.length}>Write my own task</option>
        </select></label>
        {!kit.tasks[index]&&['Requested change','Acceptance check'].map((label,i)=><label key={label}>{label}
          <input maxLength={450} value={custom[i]} onChange={e=>setCustom(custom.map((v,j)=>i===j?e.target.value:v))}/></label>)}
        {error?<p role="alert">{error}</p>:<>
          <details><summary>Preview PROJECT.md</summary><pre className="guide">{files.get('PROJECT.md')}</pre></details>
          <details open><summary>Review the remaining task</summary><pre className="guide">{files.get('prompts/task-1.md')}</pre></details>
          <details><summary>Included files ({files.size})</summary><pre className="guide">{[...files.keys()].join('\n')}</pre></details>
        </>}
        <button className="primary" disabled={!files} onClick={download}>Download project ZIP</button>
        <p role="status">{notice}</p>
      </div>
      <div className="export-panel run-commands">
        <h3>Run your project</h3>
        <p>Install {kit.runtime}. Extract the archive and run each line in the project folder.</p>
        <label>Operating system<select value={win?'windows':'unix'} onChange={e=>selectOS(e.target.value==='windows')}>
          <option value="windows">Windows PowerShell</option><option value="unix">macOS or Linux</option></select></label>
        <div className="command-block"><pre>{steps}</pre><button onClick={()=>clipboard(steps)}>Copy commands</button>
        {copy==='Commands copied.'&&<span role="status">{copy}</span>}</div>
        <p>Open http://127.0.0.1:{kit.port}/</p><h4>Check your first workflow</h4><p>{kit.sample}</p>
        <p>{kit.design}</p><p>Standalone local ZIP. No sign-in, Docker or hosted database. Use PROJECT_MEMORY.md to resume in your editor. Studio import is for React projects only.</p>
      </div>
      <div className="starter-prompt"><h3>After the first run</h3><p>{launch}</p><div className="action-row">
        <button className="primary" disabled={!files} onClick={()=>clipboard(launch)}>Copy first prompt</button></div><span role="status">{copy==="Commands copied."?"":copy}</span></div>
    </section>
  </section>;
}
