import React,{useState} from 'react';

export function FirstTask({guide,path,blocked=false,ready=true}){
 const [copy,update]=useState('');
 const message='Open PROJECT.md and '+guide+'. Implement only '+path+
   '. Check prerequisites, inspect the listed files, preserve existing behavior and run the acceptance checks. Record changes and test results in PROJECT_MEMORY.md.';
 if(!path)return <p>No implementation task is ready. Run the setup and verification checklist first.</p>;
 if(blocked)return <p>Finish the prerequisites before starting this task.</p>;
 return <div className="first-task">
   <p>Open the extracted project in your editor, then paste this into your coding agent.</p>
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
  <FirstTask key={path} guide={guide} path={path} blocked={blocked}/>
 </section>;
}
