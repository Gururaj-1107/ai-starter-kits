import React,{useState} from 'react';
import {routeHref} from './routes.mjs';
import './journey.css';

function jumpToDownload(e){
 const target=e.currentTarget.closest('.configure')?.querySelector('button.download');
 target?.scrollIntoView({block:'center'});
 target?.focus({preventScroll:true});
}

export function MobileExport({name}){
 return <div className="mobile-export"><strong>{name}</strong>
  <button type="button" className="primary" onClick={jumpToDownload}>Review ZIP download</button>
 </div>;
}

export function Journey({standalone=false,name,summary,trial=false}){
 const targets=standalone?['starter-heading','starter-technology','kit-options','kit-run','kit-prompt','kit-health']:
  ['configure-heading','starter-technology','customize-heading','run-heading','prompt-heading','build-health'];
 function jump(id){
  const target=document.getElementById(id);
  if(!target)return;
  for(let node=target;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
 }
 return <nav className="journey" aria-label="Project sections">
  <span><strong>{name}</strong> · {summary}</span>
  {['Overview','Technology','Customize','Run locally','AI handoff','Project health'].map((label,i)=>
   <React.Fragment key={label}>
    <button type="button" onClick={()=>jump(targets[i])}>{label}</button>
    {trial&&i===0&&<button type="button" onClick={()=>jump('try19')}>Try workflow</button>}
    {i===2&&<button type="button" onClick={()=>jump('review19')}>Review AI task</button>}
   </React.Fragment>)}
  <button type="button" onClick={()=>{const guide=document.getElementById('first-run');if(guide){guide.open=true;jump('first-run')}}}>Run &amp; troubleshoot</button>
  <button type="button" className="jump-download" onClick={jumpToDownload}>Go to ZIP</button>
 </nav>
}

export function HealthGuide({kit,command='npm run verify'}){
 return <section className="health-guide" id={kit?'kit-health':'build-health'}>
  <h3>Project health</h3>
  <p>Use Run &amp; troubleshoot to save your personal checklist. Only fresh verification reports supply automated test evidence.</p>
  <p>After setup, run <code>{command}</code> from the trusted project root{kit?' with Python 3.13':''}. Check the sample separately. A build alone cannot confirm the workflow.</p>
  <p>Reopen your project and import <code>verification.json</code> to check the result. Leave out credentials and data files.</p>
  <a className="secondary" href={routeHref('open')}>Check a local project</a>
 </section>
}

export function CommandSteps({commands}){
 const [status,say]=useState('');
 if(!commands.trim().includes('\n'))return null;
 return <details className="individual-commands">
  <summary>Copy one command at a time</summary>
  {commands.split('\n').filter(line=>line.trim()).map((line,i)=><div key={i}>
   <code>{line}</code><button type="button" className="secondary" onClick={async()=>{
    try{await navigator.clipboard.writeText(line);say('Copied step '+(i+1))}
    catch{say('Clipboard unavailable. Select and copy the command manually.')}
   }}>Copy step {i+1}</button></div>)}
  <p role="status">{status}</p>
 </details>
}

export function Scope({item,preset,brief}){
 const config=item.configurations?.find(c=>c.id===preset);
 const required=brief.split(' · Optional ')[0];
 const optional=brief.split(' · Optional ')[1];
 const parts=required.split(' · Required ')[1]?.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean)??[];
 const docker=item.runtime?item.runtime.includes('Docker'):config?.modules.deployment.startsWith('docker');
 const runtime=item.runtime??(docker?'Docker Compose':'Node.js');
 function includes(c,label){
  if(!c)return false;
  if(/^(authentication|login|sign[- ]in)$/i.test(label))return c.modules.auth.startsWith('better-auth');
  if(/^chatbot$/i.test(label))return c.modules.chatbot.startsWith('article-qa');
  return [...(c.features??[]),...item.capabilities].some(id=>id.split('@')[0].replaceAll('-',' ')===label.toLowerCase());
 }
 return <details className="scope-review">
  <summary>{docker?'Container setup':'Local setup'} · {runtime}</summary>
  <p>Included · {item.workflow??item.capabilities.join(', ').replaceAll('-',' ')}</p>
  <p>Configurable · Project name{item.configurations?.length>1?' and '+item.configurations.length+' tested presets':' and implementation task'}</p>
  {parts.map((label,i)=><p key={i}>{includes(config,label)?'Included':item.configurations?.some(c=>includes(c,label))?'Configurable':'Requires implementation or review'} · {label}</p>)}
  {optional&&<p>Optional · {optional}</p>}
  <p>Unsupported · Arbitrary stack changes outside the listed combinations.</p>
  {/\b(hackathon|solo|beginner|6 hours|12 hours)\b/i.test(required)&&
    <p>Demo goal · {item.sample??'Run the sample, demonstrate one complete workflow, then implement one missing requirement.'} Defer optional features.</p>}
 </details>
}
