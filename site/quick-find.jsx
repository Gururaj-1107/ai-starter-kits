import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {routeHref} from './routes.mjs';

export default function QuickFind({templates,current,pages,follow}){
  const modal=useRef(null), input=useRef(null);
  const [query,search]=useState(''),[kits,load]=useState([]),[recent,remember]=useState([]);
  const [failed,fail]=useState(false),[visible,show]=useState(false);
  useEffect(()=>{if(current)remember(list=>[current,...list.filter(id=>id!==current)].slice(0,4))},[current]);
  function open(){
    if(document.querySelector('dialog[open]')||document.documentElement.hasAttribute('data-live-demo'))return;
    search('');show(true); modal.current.showModal(); input.current.focus();
    import('../kits/catalog.mjs').then(m=>{load(m.kits);fail(false)}).catch(()=>fail(true));
  }
  useEffect(()=>{
    function shortcut(e){
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){
        e.preventDefault();open();
      }
    }
    document.addEventListener('keydown',shortcut);
    return ()=>document.removeEventListener('keydown',shortcut);
  },[]);
  const all=visible?[...templates,...kits]:[];
  const choices=[...pages,['saved','My workspace'],['compare','Compare configurations']].map(([id,name])=>({name,url:routeHref(id),meta:'Page'}));
  for(const id of recent){
    const t=all.find(t=>t.id===id||t.configurations?.some(c=>c.id===id));
    if(t)choices.unshift({name:t.name,url:t.runtime?routeHref('starter',{id}):routeHref('build',{configuration:id}),meta:'Recent'});
  }
  for(const t of all)choices.push({name:t.name,meta:t.stack,url:t.runtime?routeHref('starter',{id:t.id}):routeHref('build',{configuration:t.defaultConfiguration})});
  const matches=choices.filter(item=>query.trim().toLowerCase().split(/\s+/).every(term=>(item.name+' '+item.meta).toLowerCase().includes(term))).slice(0,18);
  return <>
    <button type="button" className="secondary quick-key" onClick={open} aria-label="Find a page or starter" title="Find a page or starter (Ctrl / ⌘ K)"><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg> <kbd>{/Mac/.test(navigator.platform)?'⌘':'Ctrl'} K</kbd></button>
    {createPortal(<dialog onClose={()=>show(false)} className="quick-find" ref={modal} aria-label="Quick navigation" onKeyDown={e=>{
      const nodes=[input.current,...modal.current.querySelectorAll('a')],index=nodes.indexOf(e.target);
      if(e.key==='Enter'&&index===0){e.preventDefault();nodes[1]?.click()}
      if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();nodes[(index+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length].focus()}
    }}>
      <div><input aria-label="Find pages and starters" ref={input} value={query} placeholder="Find pages, starters or stacks" onChange={e=>search(e.target.value)}/>
      <button className="secondary" onClick={()=>modal.current.close()}>Close</button></div>
      {failed&&<p role="status">Offline. Some projects may be missing.</p>}
      {!matches.length&&<p>No matches. Try a shorter search.</p>}
      {visible&&matches.map(({name,url,meta})=><a key={url+meta} href={url} onClick={e=>{modal.current.close();follow(e)}}>{name}<small>{meta}</small></a>)}
    </dialog>,document.body)}
  </>;
}
