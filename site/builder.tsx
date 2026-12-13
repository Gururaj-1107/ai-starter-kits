import React, { useRef, useState } from 'react';
import { routeHref, siteHref } from './routes.mjs';
import './landing.css';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[]; blueprint?: unknown };

type FeaturedStarter = { id: string; name: string; defaultConfiguration: string; presentation: { screenshot: string; alt?: string } };
type LandingProps = {
  featured: FeaturedStarter[];
  count: number;
  onSelectFeatured: (configurationId: string) => void;
  navigate: React.MouseEventHandler<HTMLAnchorElement>;
};

export function Landing({ featured, count, onSelectFeatured, navigate }: LandingProps) {
  return <div className="landing-hero">
    <div className="landing-copy">
      <h1 id="page-title" tabIndex={-1}>Give your app a <em>head start.
        <svg viewBox="0 0 336 22" preserveAspectRatio="none" aria-hidden="true">
          <path d="M4 17C82 1 237 0 331 11C269 7 145 6 62 16" />
        </svg>
      </em></h1>
      <p>Explore {count} full-stack projects. Try a live demo, then download the source code and database setup.</p>
      <div className="landing-actions">
        <a href={routeHref('catalog')} className="landing-cta" onClick={navigate}>
          Browse starters <span aria-hidden="true">→</span>
        </a>
        <a className="landing-overview-link" href={routeHref('home', null, '#overview-heading')} onClick={navigate}>
          See the walkthrough <span aria-hidden="true">↓</span>
        </a>
      </div>
    </div>
    {featured.length >= 3 && <StarterGallery featured={featured} onSelectFeatured={onSelectFeatured} navigate={navigate} />}
  </div>;
}

function StarterGallery({ featured, onSelectFeatured, navigate }: Omit<LandingProps, 'count'>) {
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
    <div className="landing-deck">
      {[previous, index, next].map((item, position) => {
        const starter = featured[item];
        return <div key={starter.id} className="landing-window" data-position={position} aria-hidden={item !== index}>
          <img src={siteHref(starter.presentation.screenshot)} alt={starter.presentation.alt ?? starter.name} draggable={false}
            fetchPriority={item === index ? 'high' : 'low'} />
        </div>;
      })}
    </div>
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

export function SetupPanel({ startup, environment }: { startup: string[]; environment: string[] }) {
  const [copied, setCopied] = React.useState(false);
  const commands = startup.join('\n');
  return <div className="run-commands">
    <p>Extract the ZIP. {environment.length ? 'Set the required environment variables using the README, then run' : 'Run'} these commands.</p>
    <pre>{commands}</pre>
    <button type="button" className="secondary" onClick={() => {
      void navigator.clipboard?.writeText(commands).then(() => setCopied(true)).catch(() => setCopied(false));
    }}>{copied ? 'Commands copied' : 'Copy setup commands'}</button>
    <p>Open <code>http://127.0.0.1:3000</code>.</p>
  </div>;
}
