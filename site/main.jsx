import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import rawCatalog from '../catalog/catalog.json';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { slots } from '../catalog/schema.mjs';
import { reviewContext, workingFeatures } from '../catalog/handoff.mjs';
import './site.css';

const catalog = createCatalog(rawCatalog);
const labels = {
  frontend: 'Frontend', backend: 'Backend', database: 'Database', auth: 'Authentication',
  chatbot: 'Chatbot', deployment: 'Deployment', 'react-vite': 'React + Vite', express: 'Express', sqlite: 'SQLite',
  'no-auth': 'None', 'better-auth': 'Better Auth', 'no-chatbot': 'None', 'article-qa': 'Article Q&A',
  local: 'Local Node.js', 'docker-compose': 'Docker Compose',
};
const moduleName = (reference) => labels[reference.split('@')[0]] ?? reference;

async function prepareProject(configuration, tasks) {
  const [{ default: sources }, { composeProject }] = await Promise.all([
    import('virtual:starter-sources'), import('../catalog/compose.mjs'),
  ]);
  return composeProject(catalog, sources, configuration, { tasks });
}

function App() {
  const [brief, setBrief] = useState('');
  const [submittedBrief, setSubmittedBrief] = useState('');
  const [filter, setFilter] = useState('');
  const [selection, setSelection] = useState(catalog.templates[0].defaultConfiguration);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [taskText, setTaskText] = useState('');
  const [taskChecks, setTaskChecks] = useState('');
  const [area, setArea] = useState('');
  const [estimate, setEstimate] = useState(null);
  const resolved = catalog.resolve(selection);
  const { template, configuration } = resolved;
  const contexts = reviewContext(resolved);
  const selectedArea = contexts.some(({ id }) => id === area) ? area : contexts[0]?.id;
  const recommendations = recommend(catalog.templates, submittedBrief);
  const shown = recommendations.filter(({ template }) =>
    `${template.name} ${template.description} ${template.keywords.join(' ')}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const recommended = submittedBrief && recommendations[0]?.score > 0 ? recommendations[0].template.id : null;

  function select(id) {
    setStatus('');
    setError('');
    setEstimate(null);
    if (catalog.resolve(id).template.id !== template.id) {
      setTasks([]);
      setTaskText('');
      setTaskChecks('');
      setArea('');
    }
    setSelection(id);
  }

  function compatible(slot, value) {
    return template.configurations.find((candidate) => slots.every((key) =>
      candidate.modules[key] === (key === slot ? value : configuration.modules[key]),
    ));
  }

  async function download() {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const [files, { archiveProject }] = await Promise.all([prepareProject(configuration.id, tasks), import('./archive.mjs')]);
      const bytes = archiveProject(files);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: `${configuration.id}.zip` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setStatus('Download started. Open README.md in the ZIP to get running.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to prepare the project.');
    } finally {
      setBusy(false);
    }
  }

  async function estimateTokens() {
    setError('');
    setBusy(true);
    try {
      const [files, { handoffInput, inputTokens }] = await Promise.all([
        prepareProject(configuration.id, tasks), import('./tokenizer.mjs'),
      ]);
      setEstimate(inputTokens(handoffInput(files)));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to estimate tokens.');
    } finally {
      setBusy(false);
    }
  }

  return <main>
    <header><span className="wordmark">Starter Kits</span></header>
    <section className="intro" aria-labelledby="page-title">
      <h1 id="page-title">Start with a working project.</h1>
      <p>Describe what you’re building, choose a tested stack, and download the source.</p>
      <form onSubmit={(event) => {
        event.preventDefault();
        setFilter('');
        setSubmittedBrief(brief.trim());
      }}>
        <label htmlFor="brief">Project brief</label>
        <textarea id="brief" maxLength={1500} rows={3} value={brief} onChange={(event) => setBrief(event.target.value)}
          placeholder="A campus help desk with searchable articles…" />
        <button type="submit" className="primary">Find starters</button>
      </form>
    </section>

    <div className="workspace">
      <section aria-labelledby="browse-heading" className="browse">
        <div className="section-heading">
          <h2 id="browse-heading">Browse starters</h2>
          <label className="search"><span className="sr-only">Search starters</span>
            <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search starters" />
          </label>
        </div>
        {submittedBrief && !recommended && <p role="status">No strong match. Select any starter to see what it includes.</p>}
        {shown.length === 0 && <p role="status">No starters match this search.</p>}
        <div className="cards">
          {shown.map(({ template: starter, matches }) => (
            <button key={starter.id} className="card" type="button" aria-pressed={starter.id === template.id}
              onClick={() => select(starter.defaultConfiguration)} disabled={busy}>
              <span className="card-title">{starter.name}</span>
              <span>{starter.description}</span>
              {matches.length > 0 && <span className="matches">{starter.id === recommended ? 'Recommended · ' : ''}Matched {matches.join(', ')}</span>}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="configure-heading" className="configure">
        <h2 id="configure-heading">Configure {template.name}</h2>
        <div className="options">
          {slots.map((slot) => {
            const options = [...new Set(template.configurations.map((item) => item.modules[slot]))];
            return <label key={slot}>{labels[slot]}
              {options.length === 1 ? <span className="fixed">{moduleName(options[0])}</span>
                : <select value={configuration.modules[slot]} disabled={busy} onChange={(event) => {
                  const next = compatible(slot, event.target.value);
                  if (next) select(next.id);
                }}>
                  {options.map((option) => <option key={option} value={option} disabled={!compatible(slot, option)}>
                    {moduleName(option)}{!compatible(slot, option) ? ' (incompatible)' : ''}
                  </option>)}
                </select>}
            </label>;
          })}
        </div>
        <p className="note">{template.id === 'tracker' ? 'Docker Compose requires Better Auth.' : 'Docker Compose requires Article Q&A.'}</p>
        <details className="handoff">
          <summary>Review AI handoff</summary>
          <h3>Already included</h3>
          <ul>{workingFeatures(resolved).map((feature) => <li key={feature}>{feature}</li>)}</ul>
          <p>The ZIP includes an <code>AGENTS.md</code> guide. Add only the tasks you still need to implement.</p>
          {tasks.length > 0 && <ol className="reviewed" aria-label="Reviewed tasks">
            {tasks.map((task, index) => <li key={`${index}-${task.text}`}>
              <span>{task.text}</span>
              <button type="button" disabled={busy} aria-label={`Remove task ${index + 1}`} onClick={() => {
                setTasks(tasks.filter((_, item) => item !== index));
                setEstimate(null);
              }}>Remove</button>
            </li>)}
          </ol>}
          {tasks.length < 8 && <form className="task-form" onSubmit={(event) => {
            event.preventDefault();
            if (!taskText.trim()) return;
            setTasks([...tasks, { area: selectedArea, text: taskText.trim(), checks: taskChecks.split('\n').filter((line) => line.trim()) }]);
            setTaskText('');
            setTaskChecks('');
            setEstimate(null);
          }}>
            <label>Relevant area <select value={selectedArea} onChange={(event) => setArea(event.target.value)} disabled={busy}>
              {contexts.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>Remaining task <textarea rows={2} maxLength={700} required disabled={busy} value={taskText}
              onChange={(event) => setTaskText(event.target.value)} /></label>
            <label>Acceptance checks (optional, one per line) <textarea rows={2} maxLength={300} disabled={busy} value={taskChecks}
              onChange={(event) => setTaskChecks(event.target.value)} /></label>
            <button type="submit" disabled={busy || !taskText.trim() || taskChecks.split('\n').filter((line) => line.trim()).length > 8}>
              Add reviewed task
            </button>
          </form>}
          <button type="button" onClick={estimateTokens} disabled={busy}>Estimate input tokens</button>
          {estimate !== null && <p role="status">{estimate.toLocaleString()} handoff input tokens (o200k_base estimate).</p>}
        </details>
        <button className="primary download" type="button" onClick={download} disabled={busy}>
          {busy ? 'Preparing ZIP…' : 'Download project ZIP'}
        </button>
        {status && <p className="notice" role="status">{status}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </div>
    <footer>
      <a href="./benchmark-results.json">Offline benchmark results</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits">GitHub source</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits/releases/latest">Latest release</a>
      <a href="./third-party-notices.txt">Third-party notices</a>
    </footer>
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
