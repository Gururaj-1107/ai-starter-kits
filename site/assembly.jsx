import React,{useState} from 'react';
import {routeHref,siteHref} from './routes.mjs';
import './assembly.css';

const layers=[
 ['Source','Open your project','Use a starter ZIP or your own code. Read the file list before you continue.'],
 ['Changes','Review the differences','Refresh with a newer copy. See changed files and likely dependencies before accepting it.'],
 ['Task','Choose one change','Describe your goal, then edit the suggested tasks and how to verify them.'],
 ['Prompt','Take only what you need','Review the selected source and token estimate before copying a prompt into your AI tool.']
];
export function Assembly({navigate}){
 const [stage,select]=useState(0);
 return <section className="assembly" aria-label="After download">
  <div className="assembly-art" aria-hidden="true">
   {layers.map(([name],i)=><span key={name} data-active={i===stage} style={{'--row':3-i}}>{name}</span>)}
  </div>
  <div><small>AFTER THE DOWNLOAD</small><h2>Keep building in your browser</h2>
   <div className="assembly-controls">{layers.map(([name],i)=><button key={name} type="button" aria-pressed={i===stage} onClick={()=>select(i)}>{name}</button>)}</div>
   <div aria-live="polite"><h3>{layers[stage][1]}</h3><p>{layers[stage][2]}</p></div>
   <a href={routeHref('open')} onClick={navigate}>Open a local project →</a>
   <p><small>Source stays on this device. <a href={siteHref('standalone-benchmark.json')}>See the input token benchmark</a></small></p>
  </div>
 </section>
}
export function StarterSteps({steps}){
 return <nav className="starter-steps" aria-label="Starter shortcuts">{steps.map(([id,name],i)=>
  <a href={'#'+id} key={id} onClick={e=>{
   const target=document.getElementById(id);
   if(!target)return;
   e.preventDefault();
   if(target.tagName==='DETAILS')target.open=true;
   target.tabIndex=-1;
   target.focus({preventScroll:true});
   target.scrollIntoView({block:'center'});
  }}><b aria-hidden="true">0{i+1}</b> {name}</a>)}</nav>
}