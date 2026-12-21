import {CommandSteps} from './journey.jsx';
import React, { useEffect, useRef, useState } from 'react';
import nodeVersion from '../.nvmrc?raw';
import { Diagnostics } from './diagnostics.jsx';
import { routeHref } from './routes.mjs';
import './setup-panel.css';

function Commands({ commands }) {
  const block = useRef(null);
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(''), 3000);
    return () => clearTimeout(timer);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(commands);
      setStatus('Copied');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block.current);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      setStatus('Selected. Use your device’s copy command.');
    }
  }
  return <div className="command-block">
    <pre ref={block}>{commands}</pre>
    <button type="button" aria-label="Copy setup commands" title="Copy setup commands" onClick={copy}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7">
        <rect x="8" y="8" width="12" height="13" rx="2" />
        <path d="M5 16H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
      </svg>
      {status === 'Copied' ? 'Copied' : <span className="copy-label">Copy</span>}
    </button>
    <span role="status" className={status === 'Copied' ? 'sr-only' : undefined}>{status}</span>
  </div>;
}

function EnvironmentStep({ variables }) {
  const [os, setOs] = useState('Windows');
  return <li>
    <div className="env-heading">
      <span>Create <code>.env</code> once.</span>
      <select aria-label="Operating system" value={os} onChange={event => setOs(event.target.value)}>
        {['Windows', 'macOS', 'Linux'].map(name => <option key={name}>{name}</option>)}
      </select>
    </div>
    <code className="env-command">{os === 'Windows' ? 'Copy-Item .env.example .env -Confirm' : 'cp -i .env.example .env'}</code>
    Set <code>{variables.join(', ')}</code> as described in README.md.
  </li>;
}

export function SetupPanel({ setup, resolved, navigate }) {
  const docker = resolved.capabilities.includes('container-runtime');
  const postgres = resolved.capabilities.includes('postgres-storage');
  const node = `Node.js ${nodeVersion.trim()} with npm`;
  return <section className="export-panel" aria-labelledby="run-heading">
    <div className="section-heading run-heading">
      <h3 id="run-heading">Run your project</h3>
      <a href={routeHref('docs', null, '#docs-run')} onClick={navigate}>Setup guide</a>
    </div>
    <div className="run-commands">
      <div className="run-requirements">
        <h4>Requirements</h4>
        <p>{docker ? 'Docker with Compose' : node}
          {postgres && !docker && ' and Docker Compose for PostgreSQL'}
          {!postgres && !docker && ' · No Docker required'}
        </p>
      </div>
      <ol>
        <li>Extract the ZIP and open {setup.environment.length ? 'PowerShell or Terminal' : 'a terminal'} in the project folder.</li>
        {setup.environment.length > 0 && <EnvironmentStep variables={setup.environment} />}
        <li>{docker || postgres ? 'Start Docker, then run the following.' : 'Install dependencies, build and start the app.'}
          <><Commands commands={setup.startup.join('\n')} /><CommandSteps commands={setup.startup.join('\n')} /></>
        </li>
        <li>Open <code>http://127.0.0.1:3000</code> in your browser.</li>
      </ol>
    </div>
  </section>;
}

export function SetupHelp({ setup, resolved }) {
  return <div className="setup-help">
    <details className="repair-tools">
      <summary>Check your first workflow</summary>
      <div className="run-commands">
        <p>{setup.sample}</p>
        {setup.steps.filter(step=>step.id==='accounts'||step.id.startsWith('workflow-')||step.id==='result').map(step=>
          <p key={step.id}>{step.label}</p>)}
        {!setup.workflow && <p>{resolved.template.presentation?.demo||resolved.template.description}</p>}
        <p>Use PROJECT_PLAN.md for the checklist and README.md for verification commands.</p>
      </div>
    </details>
    <Diagnostics configuration={resolved.configuration.id} docker={resolved.capabilities.includes('container-runtime')} />
  </div>;
}
