import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import rawCatalog from '../catalog/catalog.json';
import { version } from './package.json';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { slots } from '../catalog/schema.mjs';
import { createHandoff, reviewContext, workingFeatures } from '../catalog/handoff.mjs';
import { Landing, SetupPanel } from './builder.tsx';
import { Workspace } from './workspace.tsx';
import './site.css';

const catalog = createCatalog(rawCatalog);
const labels = {
  frontend: 'Frontend', backend: 'Backend', database: 'Database', auth: 'Authentication',
  chatbot: 'Chatbot', deployment: 'Deployment', 'react-vite': 'React + Vite', express: 'Express', sqlite: 'SQLite',
  'no-auth': 'None', 'better-auth': 'Better Auth', 'no-chatbot': 'None', 'article-qa': 'Article Q&A',
  postgres: 'PostgreSQL', 'better-auth-pg': 'Better Auth',
  local: 'Local Node.js', 'docker-compose': 'Docker Compose',
};
const moduleName = (reference) => labels[reference.split('@')[0]] ?? reference;

async function prepareProject(configuration, tasks) {
  const [{ default: packs }, { composeProject }] = await Promise.all([
    import('virtual:starter-sources'), import('../catalog/compose.mjs'),
  ]);
  const { default: sources } = await packs[catalog.resolve(configuration).template.id]();
  return composeProject(catalog, sources, configuration, { tasks });
}

function App() {
  const [brief, setBrief] = useState('');
  const [submittedBrief, setSubmittedBrief] = useState('');
  const [filter, setFilter] = useState('');
  const [selection, setSelection] = useState(() => {
    const configuration = new URL(location.href).searchParams.get('configuration');
    return catalog.templates.some((starter) => starter.configurations.some(({ id }) => id === configuration))
      ? configuration : catalog.templates[0].defaultConfiguration;
  });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [taskText, setTaskText] = useState('');
  const [taskChecks, setTaskChecks] = useState('');
  const [area, setArea] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [guide, setGuide] = useState('');
  const [fileList, setFileList] = useState(null);
  const [showWorkspace, setShowWorkspace] = useState(new URL(location.href).searchParams.get('view') === 'saved');
  const [switchTo, setSwitchTo] = useState(null);
  const switchDialog = useRef(null);
  const resolved = catalog.resolve(selection);
  const { template, configuration } = resolved;
  const contexts = reviewContext(resolved);
  const selectedArea = contexts.some(({ id }) => id === area) ? area : contexts[0]?.id;
  const recommendations = recommend(catalog.templates, submittedBrief);
  const shown = recommendations.filter(({ template }) =>
    `${template.name} ${template.description} ${template.keywords.join(' ')}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const recommended = submittedBrief && recommendations[0]?.score > 0 ? recommendations[0].template.id : null;
  const needsReview = tasks.some((task) => task.review === false);
  const docker = resolved.capabilities.includes('container-runtime');
  const authenticated = resolved.capabilities.includes('account-sessions');
  const feedback = new URL('https://github.com/Gururaj-1107/ai-starter-kits/issues/new');
  feedback.searchParams.set('template', 'usability-feedback.yml');
  feedback.searchParams.set('release_version', `v${version}`);
  feedback.searchParams.set('configuration', configuration.id);

  function select(id, decision) {
    if (id === selection) return;
    const next = catalog.resolve(id);
    const switching = next.template.id !== template.id;
    if (switching && !decision && (tasks.length || taskText.trim() || taskChecks.trim())) {
      setSwitchTo(id);
      switchDialog.current.showModal();
      return;
    }
    setStatus('');
    setError('');
    setEstimate(null);
    setGuide('');
    setFileList(null);
    if (switching && decision !== 'keep') {
      setTasks([]);
      setTaskText('');
      setTaskChecks('');
    } else {
      const nextAreas = new Set(reviewContext(next).map(({ id }) => id));
      setTasks(tasks.map((task) => switching || !nextAreas.has(task.area) ? { ...task, review: false } : task));
    }
    if (switching) {
      setArea('');
    }
    setSelection(id);
    const url = new URL(location.href);
    url.searchParams.set('configuration', id);
    history.replaceState(null, '', url);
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
    <header className="site-header"><a className="wordmark" href="./">Starter<span> Kits</span></a>
      <nav aria-label="Main navigation"><a href="#browse-heading">Catalog</a><a href="./benchmark-results.json">Benchmark</a>
        <button type="button" className="secondary" aria-expanded={showWorkspace} onClick={() => setShowWorkspace(!showWorkspace)}>Saved projects</button></nav>
    </header>
    <dialog ref={switchDialog} className="switch-dialog" aria-labelledby="switch-title" onClose={() => setSwitchTo(null)}>
      <h2 id="switch-title">Switch starters?</h2>
      <p>Keep your work and review it for the new starter, or discard it.</p>
      <form method="dialog" className="switch-actions" onSubmit={(event) => {
        const decision = event.nativeEvent.submitter.value;
        if (switchTo && decision !== 'cancel') select(switchTo, decision);
      }}>
        <button value="cancel" autoFocus>Stay here</button>
        <button value="discard">Discard tasks and switch</button>
        <button value="keep" className="primary">Keep tasks and switch</button>
      </form>
    </dialog>
    <section className="intro" aria-labelledby="page-title">
      <Landing total={catalog.templates.length} />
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
    {showWorkspace && <Workspace readyToSave={!needsReview} draft={{ schemaVersion: 1, configuration: selection, brief,
      tasks: tasks.map(({ text, area, checks }) => ({ text, area, checks })) }} onOpen={(draft) => {
        const available = catalog.templates.some((starter) => starter.configurations.some(({ id }) => id === draft.configuration));
        if (!available) { setError('This saved configuration is no longer available.'); return; }
        select(draft.configuration, 'discard');
        setBrief(draft.brief);
        setSubmittedBrief(draft.brief);
        setTasks(draft.tasks);
        setTaskText('');
        setTaskChecks('');
        setEstimate(null);
        setFileList(null);
      }} />}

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
              {matches.length > 0 && <span className="matches">{starter.id === recommended ? 'Recommended · ' : ''}Matched your brief on {matches.join(', ')}</span>}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="configure-heading" className="configure">
        <h2 id="configure-heading">Configure {template.name}</h2>
        <p className="template-summary">{template.description}</p>
        <p className="stack-label">React · Express · {resolved.capabilities.includes('postgres-storage') ? 'PostgreSQL' : 'SQLite'}</p>
        {template.presentation && <details className="template-preview">
          <summary>Preview {template.name}</summary>
          <img src={`./${template.presentation.screenshot}`} alt={template.presentation.alt} loading="lazy" />
          <p>{template.presentation.demo}</p>
        </details>}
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
        {template.id === 'tracker' && <p className="note">Docker Compose requires Better Auth.</p>}
        {template.id === 'help-desk' && <p className="note">Docker Compose requires Article Q&A.</p>}
        <details className="handoff">
          <summary>Review AI handoff</summary>
          <h3>Already included</h3>
          <ul>{workingFeatures(resolved).map((feature) => <li key={feature}>{feature}</li>)}</ul>
          <p>The ZIP includes an <code>AGENTS.md</code> guide. Add only the tasks you still need to implement.</p>
          <button type="button" disabled={busy} onClick={() => setGuide(guide ? '' : createHandoff(resolved, []).agents)}>{guide ? 'Hide guide' : 'Preview AGENTS.md'}</button>
          {guide && <pre className="guide" aria-label="AGENTS.md preview">{guide}</pre>}
          {tasks.length > 0 && <ol className="reviewed" aria-label="Reviewed tasks">
            {tasks.map((task, index) => <li key={`${index}-${task.text}`}>
              <span>{task.text}</span>
              {task.review === false && <div className="pending-review">
                {task.checks.length > 0 && <ul>{task.checks.map((check, item) => <li key={item}>{check}</li>)}</ul>}
                <label>Area for task {index + 1} <select value={contexts.some(({ id }) => id === task.area) ? task.area : contexts[0]?.id}
                  onChange={(event) => setTasks(tasks.map((entry, item) => item === index ? { ...entry, area: event.target.value } : entry))}>
                  {contexts.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select></label>
                <button type="button" onClick={() => setTasks(tasks.map((entry, item) => item === index
                  ? { ...entry, area: contexts.some(({ id }) => id === entry.area) ? entry.area : contexts[0]?.id, review: true } : entry))}>
                  Confirm task {index + 1} for this configuration
                </button>
              </div>}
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
          <button type="button" onClick={estimateTokens} disabled={busy || needsReview}>Estimate input tokens</button>
          {estimate !== null && <p role="status">{estimate.toLocaleString()} handoff input tokens (o200k_base estimate).</p>}
        </details>
        <SetupPanel docker={docker} authenticated={authenticated} postgres={resolved.capabilities.includes('postgres-storage')} />
        <button className="secondary" type="button" disabled={busy || needsReview} onClick={async () => {
          if (fileList) return setFileList(null);
          setBusy(true);
          setError('');
          try { setFileList([...await prepareProject(configuration.id, tasks)].map(([path]) => path)); }
          catch (error) { setError(error instanceof Error ? error.message : 'Unable to preview files.'); }
          finally { setBusy(false); }
        }}>{fileList ? 'Hide file tree' : 'Preview file tree'}</button>
        {fileList && <pre className="guide" aria-label="Archive file tree">{fileList.join('\n')}</pre>}
        {needsReview && <p role="status">Confirm or remove carried tasks in the AI handoff before downloading.</p>}
        <button className="primary download" type="button" onClick={download} disabled={busy || needsReview}>
          {busy ? 'Preparing ZIP…' : 'Download project ZIP'}
        </button>
        {status && <p className="notice" role="status">{status}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </div>
    <footer>
      <a href={feedback.href}>Give feedback on this configuration</a>
      <a href="./benchmark-results.json">Offline benchmark results</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits">GitHub source</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits/releases/latest">Latest release</a>
      <a href="./third-party-notices.txt">Third-party notices</a>
    </footer>
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
