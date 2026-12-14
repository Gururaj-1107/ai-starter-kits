import './plan.css';
import React,{useState} from 'react';

export function FirstTask({guide,path,blocked=false,ready=true}){
 const [copy,update]=useState('');
 const message='Open PROJECT.md and '+guide+'. Implement only '+path+
   '. Check prerequisites, inspect the listed files, preserve existing behavior and run the acceptance checks. Record changes and test results in PROJECT_MEMORY.md.';
 if(!path)return <p>No implementation task is ready. Run the setup and verification checklist first.</p>;
 if(blocked)return <p>Finish the prerequisites before starting this task.</p>;
 return <div className="first-task">
   <p>After reviewing the task, open the extracted project in your editor. Copy this short prompt into your coding agent.</p>
   <textarea aria-label="First prompt for your AI agent" readOnly value={message} rows={4} onFocus={e=>e.currentTarget.select()}/>
   <button type="button" disabled={!ready} onClick={async()=>{
     try{await navigator.clipboard.writeText(message);update('Prompt copied.')}
     catch{update('Select the prompt above and copy it manually.')}
   }}>Copy first AI prompt</button>
   <span role="status">{copy}</span>
 </div>;
}

export function ProjectStart({files,guide,path,blocked}){
 return <section className="arc-block">
  <h3>Start with PROJECT.md</h3>
  <ol><li>Extract the project ZIP and open the folder containing package.json.</li>
  <li>Follow README.md to configure, install and start the app. Test the sample workflow.</li>
  <li>Review one task and give your agent only the changes you need.</li></ol>
  <details><summary>Preview PROJECT.md</summary><pre className="guide">{files.get('PROJECT.md')}</pre></details>
  {path&&!blocked&&<details>
    <summary>Review the change and acceptance checks</summary>
    <pre className="guide" aria-label="Task in project ZIP">{files.get(path)}</pre>
  </details>}
  <FirstTask key={path} guide={guide} path={path} blocked={blocked}/>
 </section>;
}


export function QuickReview({configuration,tasks,selected,resolved,states,prepare,name}){
 const [guide,show]=useState(null);
 const [error,warn]=useState('');
 const [busy,wait]=useState(false);
 async function review(){
   wait(true);warn('');
   try{
     const files=await prepare(configuration,tasks);
     const {projectDocs}=await import('../catalog/project-docs.mjs');
     const verified=new Set(tasks.filter(t=>states.get(t.id)==='verified').map(t=>t.id));
     projectDocs(files,resolved,tasks,{active:selected,verified,name});
     const {tasks:entries}=JSON.parse(files.get('CONTEXT_INDEX.json'));
     const ready=entries[selected]?.status==='ready'?entries[selected]:entries.find(t=>t.status==='ready');
     show({files,path:ready?.path});
   }catch{warn('Unable to load project instructions. Check your connection and retry.')}
   finally{wait(false)}
 }
 return <div>
   {!guide?<button className="secondary" type="button" disabled={busy} onClick={review}>{busy?'Preparing instructions...':'Review project and first prompt'}</button>:
    <ProjectStart guide="AGENTS.md" files={guide.files} path={guide.path}/>}
   {error&&<p role="alert">{error}</p>}
 </div>;
}
