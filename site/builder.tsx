import React, { useState } from 'react';
import './landing.css';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[] };

type FeaturedStarter = { id: string; name: string; defaultConfiguration: string; presentation: { screenshot: string; alt?: string } };
const previewNames: Record<string, string> = { grocery: 'Grocery', retail: 'Retail', employees: 'People', chat: 'Team chat' };

export function Landing({ featured, onSelectFeatured, onDocs }: {
  featured?: FeaturedStarter[]; onSelectFeatured: (configurationId: string) => void; onDocs: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const [previewId, setPreviewId] = useState<string>();
  const active = featured?.find(({ id }) => id === previewId) ?? featured?.[0];
  return <div className="landing-hero">
    <div className="landing-copy">
      <h1 id="page-title" tabIndex={-1}>Big ideas.<br /><span>Working code.</span></h1>
      <p>Start with a tested full-stack app. Try it live, then download the source, setup guide, and handoff for your coding agent.</p>
      <div className="landing-actions">
        <a href="#browse-heading" className="primary landing-cta">Explore starters <span aria-hidden="true">↘</span></a>
        <a href="?view=docs#docs-quickstart" className="landing-docs-link" onClick={onDocs}>Read the quickstart <span aria-hidden="true">→</span></a>
      </div>
    </div>
    {featured && active && <figure className="landing-showcase">
      <div className="landing-stage" data-starter={active.id}>
        <div className="landing-options" role="group" aria-label="Featured starter previews">
          {featured.map((starter) => <button key={starter.id} type="button" aria-pressed={active.id === starter.id}
            aria-controls="featured-preview" onClick={() => setPreviewId(starter.id)}>{previewNames[starter.id] ?? starter.name}</button>)}
        </div>
        <div className="landing-window" id="featured-preview">
          <div className="landing-toolbar">
            <span className="landing-dots" aria-hidden="true"><i /><i /><i /></span>
            <code>{active.defaultConfiguration}.zip</code>
          </div>
          <img key={active.id} src={`./${active.presentation.screenshot}`} alt={active.presentation.alt ?? `${active.name} interface`}
            fetchPriority={active.id === featured[0]?.id ? 'high' : 'auto'} />
        </div>
      </div>
      <figcaption>
        <strong aria-live="polite">{active.name}</strong>
        <div className="landing-preview-actions">
          <button className="text-button" type="button" onClick={() => onSelectFeatured(active.defaultConfiguration)}>Configure starter</button>
          <a href={`./${active.id}-demo.html`} target="_blank" rel="noopener">Try live demo <span aria-hidden="true">↗</span></a>
        </div>
      </figcaption>
    </figure>}
  </div>;
}

export function SetupPanel({ docker, authenticated, postgres = false }: { docker: boolean; authenticated: boolean; postgres?: boolean }) {
  const [copied, setCopied] = React.useState(false);
  const commands = docker ? 'docker compose up --build -d' : `${postgres ? 'docker compose up -d db\n' : ''}npm ci\nnpm run build\nnpm start`;
  return <div className="run-commands">
    <p>Extract the ZIP. {postgres ? 'Set the database password and auth secret using the README, then run' : authenticated ? 'Set the auth secret using the README, then run' : 'Run'} these commands.</p>
    <pre>{commands}</pre>
    <button type="button" className="secondary" onClick={() => {
      void navigator.clipboard?.writeText(commands).then(() => setCopied(true)).catch(() => setCopied(false));
    }}>{copied ? 'Commands copied' : 'Copy setup commands'}</button>
    <p>Open <code>http://127.0.0.1:3000</code>.</p>
  </div>;
}
