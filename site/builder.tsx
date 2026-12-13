import React, { useState } from 'react';
import { routeHref, siteHref } from './routes.mjs';
import './landing.css';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[]; blueprint?: unknown };

type FeaturedStarter = { id: string; name: string; defaultConfiguration: string; presentation: { screenshot: string; alt?: string } };
const previewNames: Record<string, string> = { grocery: 'Grocery', retail: 'Retail', employees: 'People', chat: 'Team chat' };

export function Landing({ featured, onSelectFeatured, navigate }: {
  featured: FeaturedStarter[]; onSelectFeatured: (configurationId: string) => void; navigate: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const [previewId, setPreviewId] = useState<string>();
  const active = featured?.find(({ id }) => id === previewId) ?? featured?.[0];
  return <div className="landing-hero">
    <div className="landing-copy">
      <h1 id="page-title" tabIndex={-1}>Start with a<br /><span>working app.</span></h1>
      <p>Explore full-stack projects you can run yourself. Try a live demo, then download the source, database setup, and run instructions.</p>
      <div className="landing-actions">
        <a href={routeHref('catalog')} className="primary landing-cta" onClick={navigate}>Browse starters</a>
        <a href={routeHref('plan')} onClick={navigate}>Project Architect</a>
          <a href={routeHref('catalog',null,'#brief')} onClick={navigate}>Describe your project</a>
        <a href={routeHref('open')} onClick={navigate}>Continue project</a>
      </div>
      <a className="landing-overview-link" href={routeHref('home', null, '#overview-heading')} onClick={navigate}>
        See the walkthrough <span aria-hidden="true">↓</span>
      </a>
    </div>
    {featured && active && <figure className="landing-showcase">
      <div className="landing-options" role="group" aria-label="Featured starter previews">
        {featured.map((starter) => <button key={starter.id} type="button" aria-pressed={active.id === starter.id}
          aria-controls="featured-preview" onClick={() => setPreviewId(starter.id)}>{previewNames[starter.id] ?? starter.name}</button>)}
      </div>
      <div className="landing-stage" data-starter={active.id}>
        <div className="landing-window" id="featured-preview">
          <img key={active.id} src={siteHref(active.presentation.screenshot)} alt={active.presentation.alt ?? `${active.name} interface`}
            fetchPriority={active.id === featured[0]?.id ? 'high' : 'auto'} />
        </div>
      </div>
      <figcaption>
        <strong aria-live="polite">{active.name}</strong>
        <div className="landing-preview-actions">
          <button className="text-button" type="button" onClick={() => onSelectFeatured(active.defaultConfiguration)}>Configure starter</button>
          <a href={routeHref('demo', { starter: active.id })} onClick={navigate}>Try live demo <span aria-hidden="true">→</span></a>
        </div>
      </figcaption>
    </figure>}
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
