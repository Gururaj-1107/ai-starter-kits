import React, { useRef, useState } from 'react';
import { routeHref, siteHref } from './routes.mjs';
import './landing.css';
import './studio19.css';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[]; blueprint?: unknown };

type FeaturedStarter = { id: string; name: string; defaultConfiguration: string; database:string; preview: string; presentation: { alt?: string } };
type LandingProps = {
  featured: FeaturedStarter[];
  count: number;
  onSelectFeatured: (configurationId: string) => void;
  navigate: React.MouseEventHandler<HTMLAnchorElement>;
};

export function Landing({ featured, count, onSelectFeatured, navigate }: LandingProps) {
  return <div className="landing-hero studio19">
    <div className="landing-copy">
      <small className="open-label"><i/> OPEN SOURCE &nbsp; / &nbsp; {count} STARTERS</small>
      <h1 id="page-title" tabIndex={-1}>Start with<br/>working code.<br/><span>Build what matters.</span></h1>
      <p>Choose a tested full-stack project. Customize the stack and give your AI agent just the work that’s left.</p>
      <div className="landing-actions">
        <a href={routeHref('catalog')} className="landing-cta" onClick={navigate}>Browse starters <span aria-hidden="true">↗</span></a>
        <a className="landing-overview-link" href="#find-starter" onClick={e=>{e.preventDefault();document.querySelector<HTMLTextAreaElement>("#find-starter textarea")?.focus()}}>Describe your idea</a>
      </div>
      <a className="tour-link" href={routeHref('home', null, '#overview-heading')} onClick={navigate}>See the walkthrough <span aria-hidden="true">↓</span></a>
    </div>
    {featured.length >= 3 && <StarterGallery featured={featured} onSelectFeatured={onSelectFeatured} navigate={navigate} />}
  </div>;
}

function StarterGallery({ featured, onSelectFeatured, navigate }: Omit<LandingProps, 'count'>) {
  const [layer, focus] = useState(0);
  const [index, setIndex] = useState(0);
  const touch = useRef<React.Touch | null>(null);
  const active = featured[index];
  const previous = (index + featured.length - 1) % featured.length;
  const next = (index + 1) % featured.length;

  function swipe(event: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || event.touches.length) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - start.clientY) * 1.5)) {
      setIndex(dx < 0 ? next : previous);
    }
  }

  return <div className="landing-showcase" role="group" aria-label="Featured starter previews"
    onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0] : null; }}
    onTouchEnd={swipe}>
    <div className="cutaway" data-layer={layer} onPointerMove={e=>{
      if(e.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const r=e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--tilt',((e.clientX-r.left)/r.width*10-5)+'deg');
      e.currentTarget.style.setProperty('--pitch',((e.clientY-r.top)/r.height*-8+4)+'deg');
    }} onPointerLeave={e=>{e.currentTarget.style.removeProperty('--tilt');e.currentTarget.style.removeProperty('--pitch')}}>
      <svg viewBox="0 0 500 410" aria-hidden="true"><path d="M60 100V338l225 52 155-96V72 M60 197l205 67 175-79M265 264v118"/></svg>
      <div className="slab screen" data-current={layer===0}>
        <div className="chrome19"><i/><i/><i/> <span>{active.id} / preview</span></div>
        {featured.map((starter,i)=><img hidden={i!==index} key={starter.id} src={siteHref(starter.preview)} alt={starter.presentation.alt??starter.name} draggable={false} fetchPriority={i===index?'high':'low'}/>)}
      </div>
      {['Express API',active.database==='postgres'?'PostgreSQL':'SQLite','PROJECT.md'].map((label,i)=><div key={label} data-current={layer===i+1} className={'slab rail r'+i}><b>0{i+2}</b> {label}<span aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d={['m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18','M4 6C4 1 20 1 20 6S4 11 4 6v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0','M6 2h8l5 5v15H6zM14 2v6h5M9 12h7M9 16h5'][i]}/>
        </svg></span></div>)}
    </div>
    <div className="layer-tabs">{['App','API','Data','AI task'].map((name,i)=><button key={name} type="button" aria-pressed={layer===i} onClick={()=>focus(i)}>{name}</button>)}</div>
    <p className="layer-note" aria-live="polite">{[active.name+' · Explore the interface with sample data.','Express handles app requests. Inspect routes in the starter.',(active.database==='postgres'?'PostgreSQL · Requires a database server.':'SQLite · Records persist in a local database file.'),'Review PROJECT.md and a focused next task before export.'][layer]} {layer>0&&<a href={routeHref('starter',{id:active.id})} onClick={navigate}>Inspect starter →</a>}</p>
    <button type="button" className="gallery-prev" aria-label="Previous starter"
      title={featured[previous].name} onClick={() => setIndex(previous)}><span aria-hidden="true">←</span></button>
    <div className="gallery-caption">
      <strong id="featured-name" aria-live="polite" aria-atomic="true">{active.name}</strong>
      <button type="button" className="text-button" aria-describedby="featured-name" onClick={() => onSelectFeatured(active.defaultConfiguration)}>
        Configure starter
      </button>
      <a href={routeHref('demo', { starter: active.id })} onClick={navigate} aria-describedby="featured-name">
        Try live demo <span aria-hidden="true">↗</span>
      </a>
    </div>
    <button type="button" className="gallery-next" aria-label="Next starter"
      title={featured[next].name} onClick={() => setIndex(next)}><span aria-hidden="true">→</span></button>
  </div>;
}
