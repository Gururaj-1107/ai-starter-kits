/// <reference types="vite/client" />
import React, { type MouseEventHandler, useState } from 'react';
import { routeHref } from './routes.mjs';
import './documentation.css';

const sections = [
  ['docs-quickstart', 'Quickstart'],
  ['docs-run', 'Configure & run'],
  ['docs-reopen', 'Troubleshooting & upgrades'],
  ['docs-handoff', 'AI handoff'],
  ['docs-saved', 'Saved projects'],
] as const;

function CommandBlock({ title, commands }: { title: string; commands: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'unavailable'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(commands);
      setStatus('copied');
    } catch {
      setStatus('unavailable');
    }
  }

  return <div className="docs-command">
    <div className="docs-command-header">
      <h3>{title}</h3>
      <button type="button" aria-label={`Copy ${title} commands`} onClick={() => void copy()}>
        {status === 'copied' ? 'Copied' : 'Copy'}
      </button>
    </div>
    <pre tabIndex={0} aria-label={`${title} commands`}><code>{commands}</code></pre>
    <span className={status === 'unavailable' ? 'docs-copy-feedback' : 'docs-visually-hidden'} role="status">
      {status === 'copied' && 'Commands copied.'}
      {status === 'unavailable' && 'Select the commands to copy them manually.'}
    </span>
  </div>;
}

export function Documentation({ onBrowse }: { onBrowse?: MouseEventHandler<HTMLAnchorElement> }) {
  const [query,search]=useState('');
  const terms=['download zip project brief template catalog','python java go node docker sqlite requirements environment install windows commands startup','verification.json report stale migration restore failure troubleshooting database checkpoint','tokens context budget prompt agents remaining work planner','account login oauth google github drafts workspace'];
  const matches=sections.filter(([,label],i)=>query.trim().toLowerCase().split(/\s+/).every(word=>(label.toLowerCase()+' '+terms[i]).includes(word)));
  return <section className="docs-page"  id="documentation" aria-labelledby="docs-title">
    <header className="docs-hero">
      <h1 id="docs-title" tabIndex={-1}>Documentation</h1>
      <p>Get a starter running, review what shipped in the ZIP, and hand off your next task.</p>
      <a href={routeHref('community',{solutions:'1'})}>Search community solutions</a>
    </header>

    <div className="docs-layout">
      <nav className="docs-sidebar" aria-label="Documentation sections">
        <p>On this page</p>
        <label>Filter topics<input type="search" value={query} onChange={e=>search(e.target.value)} style={{width:'100%'}}/></label>
        {!matches.length&&<p>No topics match. Try setup, verification or agent prompts.</p>}
        <ul>{matches.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ul>
      </nav>

      <div className="docs-articles">
        <section className="docs-article" id="docs-quickstart" aria-labelledby="docs-quickstart-heading" tabIndex={-1}>
          <h2 id="docs-quickstart-heading">Quickstart</h2>
          <ol className="docs-steps">
            <li><h3>Find a starter</h3><p>Enter a project brief and choose <strong>Find starters</strong>, or browse by domain and workflow. Choose <strong>Try live demo</strong> on any starter to explore its default configuration with sample data. Switch roles where available. Select <strong>Try challenge</strong> for a guided task, or <strong>Reset sample data</strong> to start over.</p></li>
            <li><h3>Pick a configuration</h3><p>Check the working features and choose a tested combination of database, sign-in, and deployment.</p></li>
            <li><h3>Download the ZIP</h3><p>Extract it into a project folder and open the included <code>README.md</code> for the setup steps.</p></li>
          </ol>
          <a className="docs-action" href={routeHref('catalog')} onClick={onBrowse}>Browse starters <span aria-hidden="true">→</span></a>
        </section>

        <section className="docs-article" id="docs-run" aria-labelledby="docs-run-heading" tabIndex={-1}>
          <h2 id="docs-run-heading">Configure &amp; run</h2>
          <p>Standalone Python, Java and Go projects include a README with native commands, sample data and storage details. Use the selected operating system and run each step from the extracted folder.</p>
          <p>For a trusted starter, run <code>npm run verify</code> when provided, or use Python 3.13 with <code>verify.py</code> after standalone setup. Open Continue project and load verification.json. A stale result needs a new run. Check the example manually before marking tasks complete.</p>
          <p>The remaining work planner creates a separate review folder. Read the generated task and compare it with your edits before passing it to your agent.</p>

          <p>Run commands from the extracted project folder. Follow that ZIP’s <code>README.md</code> for its Node version, environment variables, and startup order.</p>

          <div className="docs-callout">
            <h3>Set up the environment</h3>
            <p>When the starter needs configuration, copy <code>.env.example</code> to <code>.env</code> and fill in the values named in the README. Authenticated starters need a fresh <code>BETTER_AUTH_SECRET</code>. PostgreSQL starters also need matching database credentials.</p>
          </div>

          <div className="docs-commands">
            <CommandBlock title="Local Node.js" commands={'npm ci\nnpm run build\nnpm start'} />
            <CommandBlock title="Docker Compose" commands="docker compose up --build -d" />
          </div>

          <p>For a local Node.js configuration with PostgreSQL, start the bundled database first with <code>docker compose up -d --wait db</code>. When the app is ready, open <code>http://127.0.0.1:3000</code> or the port configured in the README.</p>
          <h3>Try the AI tools</h3>
          <p>Compare a resume with a job description, ask a PDF a question and follow the page citation, or type “Call Sam tomorrow at 3pm” in Personal Assistant. For PDF imports, use a file with selectable text.</p>
          <p>The demos keep your work in memory until you leave. Each downloaded app saves to SQLite on your device and works without a model. For generated responses, start Ollama with a local text model, set <code>OLLAMA_MODEL</code> in <code>.env</code> to its installed name and restart the app.</p>
          <h3>Set up accounts</h3>
          <p>For role-based starters, register in the app and use the README’s role-provisioning command with the displayed account ID. The README also explains how to load synthetic demo data where available. Run <code>npm test</code> after the build to verify the starter.</p>
        </section>

        <section className="docs-article" id="docs-reopen" aria-labelledby="docs-reopen-heading" tabIndex={-1}>
          <h2 id="docs-reopen-heading">Troubleshooting &amp; upgrades</h2>
          <p>Keep working in your local editor after downloading a starter. If you run into a build error or want to check for an upgrade, you can inspect a ZIP or folder in this browser tab.</p>
          <p>For verified exports, compare your edits with the original files. Supported upgrades download as a separate ZIP, leaving your local files untouched. If your README mentions <strong>Continue project</strong>, use the link below.</p>
          <a className="docs-action" href={routeHref('open')} onClick={onBrowse}>Troubleshoot or upgrade a project</a>
          <h3>Publishing a template update</h3>
          <p>Open <strong>My templates</strong> in Community, choose your published repository and select <strong>Submit update</strong>. Enter the new GitHub commit SHA. The previous version stays available until an admin approves the update.</p>
        </section>

        <section className="docs-article" id="docs-handoff" aria-labelledby="docs-handoff-heading" tabIndex={-1}>
          <h2 id="docs-handoff-heading">AI handoff</h2>
          <p>Every starter has a ready-to-use prompt below the download controls. Choose <strong>Copy prompt</strong> and paste it into your coding tool with the extracted project open. It covers local setup and a sample workflow.</p>
          <p>Optional project tasks are separate. Open <strong>My workspace</strong> and expand <strong>Project tasks</strong> to review changes for your project ZIP.</p>
          <dl className="docs-files">
            <div><dt><code>AGENTS.md</code></dt><dd>Entry points, working features, and verification commands for the chosen configuration.</dd></div>
            <div><dt><code>prompts/task-*.md</code></dt><dd>Focused instructions and acceptance checks for each task you reviewed.</dd></div>
            <div><dt><code>project.json</code></dt><dd>The manifest that records the starter and configuration in the archive.</dd></div>
          </dl>
          <p>Give your coding agent the extracted project and start with the guide and the relevant task prompt. If you carry tasks to a different starter, review them again before downloading.</p>
        </section>

        <section className="docs-article" id="docs-saved" aria-labelledby="docs-saved-heading" tabIndex={-1}>
          <h2 id="docs-saved-heading">Saved projects</h2>
          <p>Browsing, matching a brief, reviewing the handoff, and exporting a ZIP run in your browser without an account.</p>
          <p>On a site with the workspace enabled, open <strong>Saved projects</strong> and sign in with GitHub. Explicitly save a draft to keep its brief and reviewed tasks in your private workspace. You can reopen it on another device or restore an earlier revision.</p>
        </section>
      </div>
    </div>
  </section>;
}
