import React from 'react';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[] };

export function Landing({ total }: { total: number }) {
  return <div className="hero-copy">
    <h1 id="page-title">From project brief<br />to running code.</h1>
    <p>Pick a tested full-stack starter, configure it, and download the source with a focused AI handoff.</p>
    <a href="#browse-heading" className="hero-link">Browse {total} starters <span aria-hidden="true">↓</span></a>
  </div>;
}

export function SetupPanel({ docker, authenticated, postgres = false }: { docker: boolean; authenticated: boolean; postgres?: boolean }) {
  const [copied, setCopied] = React.useState(false);
  const commands = docker ? 'docker compose up --build -d' : `${postgres ? 'docker compose up -d db\n' : ''}npm ci\nnpm run build\nnpm start`;
  return <div className="run-commands">
    <p>After extracting the ZIP{authenticated ? ', set the auth secret using the README, then run' : ', run'}:</p>
    <pre>{commands}</pre>
    <button type="button" className="secondary" onClick={() => {
      void navigator.clipboard?.writeText(commands).then(() => setCopied(true)).catch(() => setCopied(false));
    }}>{copied ? 'Commands copied' : 'Copy setup commands'}</button>
    <p>Open <code>http://127.0.0.1:3000</code>.</p>
  </div>;
}
