import React from 'react';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[] };

type FeaturedStarter = { name: string; defaultConfiguration: string; presentation: { screenshot: string } };

export function Landing({ featured, onSelectFeatured, onDocs }: {
  featured?: FeaturedStarter; onSelectFeatured: () => void; onDocs: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  return <div className="hero">
    <div className="hero-copy">
      <h1 id="page-title" tabIndex={-1}>Start with a<br /> <span>working app.</span></h1>
      <p>Pick a tested full-stack starter. Download the source with a handoff for your coding agent.</p>
      <div className="hero-actions">
        <a href="#browse-heading" className="primary hero-cta">Explore starters <span aria-hidden="true">↘</span></a>
        <a href="?view=docs#docs-quickstart" className="secondary hero-cta" onClick={onDocs}>Read the quickstart</a>
      </div>
    </div>
    {featured && <figure className="hero-preview">
      <div className="hero-stage">
        <div className="preview-frame">
          <div className="preview-toolbar"><span className="window-controls" aria-hidden="true"><i /><i /><i /></span>
            <code>{featured.defaultConfiguration}.zip</code></div>
          <img src={`./${featured.presentation.screenshot}`} alt="" fetchPriority="high" />
        </div>
      </div>
      <figcaption>
        <div><span>Featured starter</span><strong>{featured.name}</strong></div>
        <div className="featured-actions">
          <a className="text-button featured-action" href="./grocery-demo.html" target="_blank" rel="noopener">Try live demo <span aria-hidden="true">↗</span></a>
          <button className="text-button featured-action" type="button" onClick={onSelectFeatured}>Configure starter</button>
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
