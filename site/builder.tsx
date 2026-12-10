import React from 'react';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[] };

export function Landing() {
  return <div className="hero-copy">
    <h1 id="page-title">Build from a<br />working starter.</h1>
    <p>Find a full-stack project that fits your brief. Configure it, add an AI handoff, and take the source code with you.</p>
    <a href="#browse-heading" className="hero-link">Browse the catalog <span aria-hidden="true">↓</span></a>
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
