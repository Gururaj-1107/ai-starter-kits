import React from 'react';
import './assembly.css';
export function StarterSteps({steps}){
 return <nav className="starter-steps" aria-label="Starter shortcuts">{steps.map(([id,name],i)=>
  <a href={'#'+id} key={id} onClick={e=>{
   const target=document.getElementById(id);
   if(!target)return;
   e.preventDefault();
   for(let node=target;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
   target.tabIndex=-1;
   target.focus({preventScroll:true});
   target.scrollIntoView({block:'center'});
  }}><b aria-hidden="true">0{i+1}</b> {name}</a>)}</nav>
}