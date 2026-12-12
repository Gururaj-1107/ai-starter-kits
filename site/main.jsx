import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import rawCatalog from '../catalog/catalog.json';
import { version } from './package.json';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { parseProjectBrief, recommendProject, requirementCoverage } from '../catalog/recommend-project.mjs';
import { slots } from '../catalog/schema.mjs';
import { createHandoff, reviewContext, workingFeatures } from '../catalog/handoff.mjs';
import { Landing, SetupPanel } from './builder.tsx';
import { CatalogView, catalogLinkFilters, stackLabel } from './catalog-view.tsx';
import { BriefReview } from './brief-review.jsx';
import { ProjectMatches } from './project-matches.jsx';
import { createProjectPlan, projectPlanPath } from './project-plan.mjs';
import { projectSetup } from './project-setup.mjs';
import { SetupChecklist } from './setup-checklist.jsx';
import { Workspace } from './workspace.tsx';
import './fonts.css';
import './site.css';
import { Documentation } from './documentation.tsx';

const catalog = createCatalog(rawCatalog);
const liveDemos = new Set(['grocery', 'retail', 'employees', 'chat']);
const featured = catalog.templates.filter(({ id, presentation }) => liveDemos.has(id) && presentation);
const defaultConfiguration = catalog.templates[0].defaultConfiguration;
const communityHref = '?view=community';
const configurationIds = new Set(catalog.templates.flatMap(({ configurations }) => configurations.map(({ id }) => id)));
const OpenProject = lazy(() => import('./open-project.jsx'));
const Community = lazy(() => import('./community.jsx'));
const DecisionWalkthrough = lazy(() => import('./decision-walkthrough.jsx'));
const walkthroughStarters = new Set(['study-planner', 'classroom-quiz', 'publishing-desk']);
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
  const [showImport, setShowImport] = useState(false);
  const [walkthrough, setWalkthrough] = useState(null);
  const [brief, setBrief] = useState('');
  const [submittedBrief, setSubmittedBrief] = useState('');
  const [requirements, setRequirements] = useState([]);
  const [matchSetup, setMatchSetup] = useState({});
  const [projectName, setProjectName] = useState('');
  const [setupProgress, setSetupProgress] = useState({});
  const [searchRevision, setSearchRevision] = useState(0);
  const [selection, setSelection] = useState(() => {
    const configuration = new URL(location.href).searchParams.get('configuration');
    return catalog.templates.some((starter) => starter.configurations.some(({ id }) => id === configuration))
      ? configuration : defaultConfiguration;
  });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [editingTask, setEditingTask] = useState(null);
  const [taskText, setTaskText] = useState('');
  const [taskChecks, setTaskChecks] = useState('');
  const [area, setArea] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const [promptPreview, setPromptPreview] = useState(null);
  const [guide, setGuide] = useState('');
  const [fileList, setFileList] = useState(null);
  const [linkStatus, setLinkStatus] = useState('');
  const [showWorkspace, setShowWorkspace] = useState(new URL(location.href).searchParams.get('view') === 'saved');
  const [route, setRoute] = useState(() => location.search);
  const routeParams = new URLSearchParams(route);
  const showDocs = routeParams.get('view') === 'docs';
  const showCommunity = routeParams.get('view') === 'community';
  const outsideBuilder = showDocs || showCommunity;
  const [switchTo, setSwitchTo] = useState(null);
  const switchDialog = useRef(null);
  const detailHeading = useRef(null);
  const handoffDetails = useRef(null);
  const comparison = useRef(null);
  const resolved = catalog.resolve(selection);
  const { template, configuration } = resolved;
  const contexts = reviewContext(resolved);
  const selectedArea = contexts.some(({ id }) => id === area) ? area : contexts[0]?.id;
  const activeRequirements = useMemo(() => requirements.map((line) => line.trim()).filter(Boolean), [requirements]);
  const matchResult = useMemo(() => recommendProject(catalog, activeRequirements, matchSetup), [activeRequirements, matchSetup]);
  const recommendedConfigurations = Object.fromEntries(matchResult.suggestions.map(({ template, configuration }) => [template.id, configuration.id]));
  const recommendations = useMemo(() => {
    const order = matchResult.suggestions.map(({ template }) => template.id);
    const expectedOrder = (id) => order.includes(id) ? order.indexOf(id) : order.length;
    return recommend(catalog.templates, activeRequirements.join(' ')).sort((a, b) => expectedOrder(a.template.id) - expectedOrder(b.template.id));
  }, [matchResult, activeRequirements]);
  const needsReview = tasks.some((task) => task.review === false);
  const selectedPromptIndex = Math.min(promptIndex, Math.max(0, tasks.length - 1));
  const setup = projectSetup(resolved);
  const completedSetup = setupProgress[configuration.id] ?? new Set();
  const plan = createProjectPlan(resolved, projectName, tasks.filter((task) => task.review !== false), selectedPromptIndex, completedSetup);
  const canPrefillTask = !busy && !taskText.trim() && !taskChecks.trim() && editingTask === null && tasks.length < 8;
  const handoffKey = JSON.stringify([configuration.id, tasks, selectedPromptIndex]);
  const checks = taskChecks.split('\n').map((line) => line.trim()).filter(Boolean);
  const checksInvalid = checks.length > 8 || checks.some((line) => line.length > 300);
  const feedback = new URL('https://github.com/Gururaj-1107/ai-starter-kits/issues/new');
  feedback.searchParams.set('template', 'usability-feedback.yml');
  feedback.searchParams.set('release_version', `v${version}`);
  feedback.searchParams.set('configuration', configuration.id);

  useEffect(() => {
    function syncView() { setRoute(location.search); }
    window.addEventListener('popstate', syncView);
    return () => window.removeEventListener('popstate', syncView);
  }, []);

  useEffect(() => {
    document.title = showDocs ? 'Documentation | Starter Kits' : showCommunity ? 'Community | Starter Kits' : 'Starter Kits';
    if (location.hash) revealSection(location.hash.slice(1));
  }, [showDocs, showCommunity]);

  function revealSection(id, atTop = false) {
    requestAnimationFrame(() => {
      const element = document.getElementById(id);
      if (!element) return;
      if (atTop) window.scrollTo({ top: 0, behavior: 'instant' });
      else element.scrollIntoView({ behavior: 'instant' });
      element.focus({ preventScroll: true });
    });
  }

  function navigate(event, destination = event.currentTarget.href) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const url = new URL(destination, location.href);
    const view = url.searchParams.get('view');
    if (view !== 'docs' && selection !== defaultConfiguration) url.searchParams.set('configuration', selection);
    if (url.href !== location.href) history.pushState(null, '', url);
    setRoute(url.search);
    if (view === 'saved') setShowWorkspace(true);
    revealSection(url.hash.slice(1) || (view === 'docs' ? 'docs-title' : view === 'community' ? 'community-title' : 'page-title'), !url.hash);
  }

  function select(id, decision) {
    if (id === selection) return true;
    const next = catalog.resolve(id);
    const switching = next.template.id !== template.id;
    if (switching && !decision && (tasks.length || taskText.trim() || taskChecks.trim())) {
      setSwitchTo(id);
      switchDialog.current.showModal();
      return false;
    }
    setStatus('');
    setError('');
    setEstimate(null);
    setGuide('');
    setFileList(null);
    setLinkStatus('');
    if (switching && decision !== 'keep') {
      setTasks([]);
      setTaskText('');
      setTaskChecks('');
      setEditingTask(null);
    } else {
      const nextAreas = new Set(reviewContext(next).map(({ id }) => id));
      setTasks(tasks.map((task) => switching || !nextAreas.has(task.area) ? { ...task, review: false } : task));
    }
    if (switching) {
      setArea('');
      setWalkthrough(null);
    }
    setSelection(id);
    const url = new URL(location.href);
    url.searchParams.set('configuration', id);
    history.replaceState(null, '', url);
    return true;
  }

  function focusSelection() {
    requestAnimationFrame(() => {
      detailHeading.current?.focus({ preventScroll: true });
      document.getElementById('configure-panel')?.scrollIntoView({ block: 'start' });
    });
  }

  function resetTaskForm() {
    setEditingTask(null);
    setTaskText('');
    setTaskChecks('');
  }

  function prefillTask({ text, checks = [], area }) {
    setTaskText(text);
    setTaskChecks(checks.join('\n'));
    if (area) setArea(area);
    handoffDetails.current.open = true;
    requestAnimationFrame(() => document.getElementById('remaining-task')?.focus());
  }

  function toggleSetupStep(step) {
    setSetupProgress((current) => {
      const next = new Set(current[configuration.id]);
      if (next.has(step)) next.delete(step);
      else next.add(step);
      return { ...current, [configuration.id]: next };
    });
  }

  function submitBrief(value) {
    const parsed = parseProjectBrief(value);
    setRequirements(parsed.requirements);
    setMatchSetup(parsed.setup);
    setSubmittedBrief(value);
    setSearchRevision((revision) => revision + 1);
  }

  function openComparison(event) {
    event.preventDefault();
    comparison.current.open = true;
    revealSection('compare-heading');
  }

  async function copyConfiguration() {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('configuration', configuration.id);
    for (const [key, value] of Object.entries(catalogLinkFilters(new URLSearchParams(location.search)))) url.searchParams.set(key, value);
    try {
      await navigator.clipboard.writeText(url.href);
      setLinkStatus('Configuration link copied.');
    } catch {
      setLinkStatus(url.href);
    }
  }

  function compatible(slot, value) {
    return template.configurations.find((candidate) => slots.every((key) =>
      candidate.modules[key] === (key === slot ? value : configuration.modules[key]),
    ));
  }

  async function download() {
    setBusy('download');
    setError('');
    setStatus('');
    try {
      const [files, { archiveProject, downloadArchive }, { stampProject }] = await Promise.all([
        prepareProject(configuration.id, tasks), import('./archive.mjs'), import('./project-version.mjs'),
      ]);
      files.set(projectPlanPath, plan);
      downloadArchive(archiveProject(await stampProject(files)), `${configuration.id}.zip`);
      setStatus('Download started. Open README.md in the ZIP to get running.');
    } catch (error) {
      setError(error instanceof Error && !(error instanceof TypeError) ? error.message
        : 'Unable to prepare the project. Check your connection and reload to try again.');
    } finally {
      setBusy(null);
    }
  }

  async function estimateTokens() {
    setError('');
    setBusy('estimate');
    try {
      const [files, { handoffInput, inputTokens }] = await Promise.all([
        prepareProject(configuration.id, tasks), import('./tokenizer.mjs'),
      ]);
      setEstimate(inputTokens(handoffInput(files)));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to estimate tokens.');
    } finally {
      setBusy(null);
    }
  }

  async function previewTask() {
    setBusy('estimate');
    setError('');
    try {
      const [files, { inputTokens, handoffInput }] = await Promise.all([
        prepareProject(configuration.id, tasks), import('./tokenizer.mjs'),
      ]);
      const agents = files.get('AGENTS.md');
      const path = `prompts/task-${selectedPromptIndex + 1}.md`;
      const prompt = files.get(path);
      setPromptPreview({ key: handoffKey, agents, path, prompt,
        tokens: inputTokens(handoffInput(new Map([['AGENTS.md', agents], [path, prompt]]))) });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to preview the handoff.'); }
    finally { setBusy(null); }
  }

  async function downloadTask() {
    if (promptPreview?.key !== handoffKey) return;
    setBusy('download');
    setError('');
    try {
      const { archiveProject, downloadArchive } = await import('./archive.mjs');
      const files = new Map([['AGENTS.md', promptPreview.agents], [promptPreview.path, promptPreview.prompt]]);
      downloadArchive(archiveProject(files), `${configuration.id}-handoff-task-${selectedPromptIndex + 1}.zip`);
    } catch {
      setError('Unable to download the selected handoff. Try again.');
    } finally { setBusy(null); }
  }

  return <div className="site-shell">
    <a className="skip-link" href={showDocs ? '#docs-quickstart' : showCommunity ? '#community-title' : '#browse-heading'}>{showDocs ? 'Skip to quickstart' : 'Skip to catalog'}</a>
    <header className="site-header">
      <a className="wordmark" href={outsideBuilder ? './#page-title' : '#page-title'} onClick={outsideBuilder ? navigate : undefined}><span className="brand-sign" aria-hidden="true" />Starter Kits</a>
      <nav aria-label="Main navigation">
        <a href={outsideBuilder ? './#browse-heading' : '#browse-heading'} aria-current={outsideBuilder ? undefined : 'page'} onClick={outsideBuilder ? navigate : undefined}>Catalog</a>
        <a href={communityHref} aria-current={showCommunity ? 'page' : undefined} onClick={communityHref.startsWith('?') ? navigate : undefined}>Community</a>
        <a href="?view=docs" aria-current={showDocs ? 'page' : undefined} onClick={navigate}>Documentation</a>
      </nav>
      <div className="site-actions">
        <button type="button" id="open-project-button" className="secondary" aria-expanded={!outsideBuilder && showImport} onClick={(event) => {
          if (outsideBuilder) {
            navigate(event, './');
            setShowImport(true);
          } else setShowImport(!showImport);
        }}>Open existing project</button>
        <button type="button" className="secondary" aria-expanded={!outsideBuilder && showWorkspace} onClick={(event) => {
          if (outsideBuilder) navigate(event, '?view=saved#saved-heading');
          else {
            setShowWorkspace(!showWorkspace);
            if (!showWorkspace) revealSection('saved-heading');
          }
        }}>Saved projects</button>
      </div>
    </header>
    <main>
    {showDocs && <Documentation onBrowse={navigate} />}
    {showCommunity && <Suspense fallback={<p role="status">Opening Community…</p>}>
      <Community listingId={routeParams.get('template')} navigate={navigate} />
    </Suspense>}
    <div hidden={outsideBuilder}>
    <dialog ref={switchDialog} className="switch-dialog" aria-labelledby="switch-title" onClose={() => setSwitchTo(null)}>
      <h2 id="switch-title">Switch starters?</h2>
      <p>Keep your work and review it for the new starter, or discard it.</p>
      <form method="dialog" className="switch-actions" onSubmit={(event) => {
        const decision = event.nativeEvent.submitter.value;
        if (switchTo && decision !== 'cancel' && select(switchTo, decision)) focusSelection();
      }}>
        <button value="cancel" autoFocus>Stay here</button>
        <button value="discard">Discard tasks and switch</button>
        <button value="keep" className="primary">Keep tasks and switch</button>
      </form>
    </dialog>
    <section className="intro" aria-labelledby="page-title">
      <Landing featured={outsideBuilder ? undefined : featured} onSelectFeatured={(id) => { if (select(id)) focusSelection(); }} onDocs={navigate} />
    </section>
    {showImport && <Suspense fallback={<p role="status">Opening ZIP tools…</p>}>
      <OpenProject prepareProject={prepareProject} configurationIds={configurationIds} onClose={() => {
        setShowImport(false);
        document.getElementById('open-project-button')?.focus();
      }}
        makeHandoff={(configurationId, paths, tasks) => createHandoff(catalog.resolve(configurationId), paths, tasks)}
        taskAreas={(configurationId) => reviewContext(catalog.resolve(configurationId))} />
    </Suspense>}
    {showWorkspace && <Workspace readyToSave={!needsReview} exporting={Boolean(busy)} onLocalExport={download}
      draft={{ schemaVersion: 1, configuration: selection, brief,
      tasks: tasks.map(({ text, area, checks }) => ({ text, area, checks })) }} onOpen={(draft) => {
        const available = catalog.templates.some((starter) => starter.configurations.some(({ id }) => id === draft.configuration));
        if (!available) { setError('This saved configuration is no longer available.'); return; }
        select(draft.configuration, 'discard');
        setProjectName('');
        setSetupProgress({});
        setBrief(draft.brief);
        submitBrief(draft.brief);
        setTasks(draft.tasks);
        resetTaskForm();
        setEstimate(null);
        setFileList(null);
      }} />}

    <div className="workspace">
      <CatalogView key={searchRevision} entries={recommendations} selected={template.id} recommendedConfigurations={recommendedConfigurations}
        hasBrief={Boolean(submittedBrief)} busy={Boolean(busy)} onSelect={(id) => { if (select(id)) focusSelection(); }}>
        <form className="brief-form" onSubmit={(event) => {
          event.preventDefault();
          submitBrief(brief.trim());
          revealSection('browse-heading');
        }}>
          <div className="brief-label"><label htmlFor="brief">Project brief</label>
            <p id="brief-note">Find from my brief. Stays in this tab unless you save it.</p></div>
          <textarea id="brief" aria-describedby="brief-note" maxLength={1500} rows={2} value={brief} onChange={(event) => setBrief(event.target.value)}
            placeholder="A campus help desk with searchable articles…" />
          <button type="submit" className="primary">Find starters <span aria-hidden="true">→</span></button>
          {submittedBrief && <div className="brief-results">
            <p role="status">{matchResult.blockers.length ? 'No tested configuration meets the required setup.' :
              `${matchResult.suggestions.length} suggested ${matchResult.suggestions.length === 1 ? 'starter' : 'starters'}`}</p>
            <button type="button" className="text-button" onClick={openComparison}>Compare matches and requirements</button>
          </div>}
        </form>
      </CatalogView>
      <details className="compare-panel" ref={comparison}>
        <summary id="compare-heading">Compare configurations</summary>
        <ProjectMatches key={searchRevision} active={Boolean(submittedBrief)} requirements={requirements} onRequirements={setRequirements}
          setup={matchSetup} onSetup={setMatchSetup} result={matchResult} busy={Boolean(busy)}
          onSelect={(id) => { if (select(id)) focusSelection(); }} />
      </details>

      <section aria-labelledby="configure-heading" className="configure" id="configure-panel">
        <a className="back-to-catalog" href="#browse-heading">← Back to catalog</a>
        <nav className="project-steps" aria-label="Project steps">
          <a href="#compare-heading" onClick={openComparison}>Compare</a><a href="#customize-heading">Customize</a><a href="#checklist-heading">Build checklist</a>
        </nav>
        <div className="configuration-intro" key={template.id}>
          <div className="configuration-summary">
            <p className="stack-label">{stackLabel(template.stack)}</p>
            <h2 id="configure-heading" ref={detailHeading} tabIndex={-1}>Configure {template.name}</h2>
            <p className="template-summary">{template.description}</p>
            <div className="detail-actions">
              {liveDemos.has(template.id) && <a className="secondary demo-link"
                href={`./${template.id}-demo.html`} aria-label={`Try the ${template.name} demo`} target="_blank" rel="noopener">
                Try live demo <span aria-hidden="true">↗</span>
              </a>}
              {walkthroughStarters.has(template.id) && <button type="button" className="secondary" id="try-walkthrough"
                aria-expanded={walkthrough === template.id} onClick={() => setWalkthrough(template.id)}>Try sample walkthrough</button>}
              <a href="#export-heading">Go to download <span aria-hidden="true">↓</span></a>
            </div>
            <div className="feature-summary">
              <h3>What’s included</h3>
              <ul>{workingFeatures(resolved).map((feature) => <li key={feature}>{feature}</li>)}</ul>
            </div>
          </div>
          {template.presentation && <figure className="template-preview">
            <a href={`./${template.presentation.screenshot}`} target="_blank" rel="noreferrer" aria-label={`Open full screenshot of ${template.name}`}>
              <img src={`./${template.presentation.screenshot}`} alt={template.presentation.alt} loading="lazy" />
            </a>
            <figcaption>{template.presentation.demo}</figcaption>
          </figure>}
        </div>
        {walkthrough === template.id && <Suspense fallback={<p role="status">Opening walkthrough…</p>}>
          <DecisionWalkthrough key={template.id} starter={template.id} close={() => {
            setWalkthrough(null);
            requestAnimationFrame(() => document.getElementById('try-walkthrough')?.focus());
          }} useStarter={() => { setWalkthrough(null); revealSection('customize-heading'); }} />
        </Suspense>}
        <div className="configuration-steps">
          <div className="configuration-controls">
            <div className="configuration-heading"><h3 id="customize-heading" tabIndex={-1}>Customize configuration</h3>
              <button type="button" className="text-button" onClick={copyConfiguration}>Copy configuration link</button></div>
            <label>Project name <input value={projectName} maxLength={80} placeholder={template.name}
              onChange={(event) => setProjectName(event.target.value)} /></label>
            {!matchResult.eligible.some((entry) => entry.configuration.id === configuration.id) &&
              <p className="note">This preset does not meet the required setup in Compare.</p>}
            {linkStatus && <p className="notice" role="status">{linkStatus}</p>}
            {template.configurations.length > 1 && <div className="configuration-presets" role="group" aria-label="Tested configurations">
              {template.configurations.map((preset) => {
                const { deployment, database, auth, chatbot } = preset.modules;
                const extras = [moduleName(database), auth.startsWith('no-auth@') ? 'No sign-in' : moduleName(auth),
                  ...(chatbot.startsWith('no-chatbot@') ? [] : [moduleName(chatbot)])];
                return <button key={preset.id} type="button" aria-pressed={preset.id === configuration.id} disabled={busy} onClick={() => select(preset.id)}>
                  <strong>{moduleName(deployment)}</strong><span>{extras.join(' · ')}</span>
                </button>;
              })}
            </div>}
            <div className="options">
              {slots.map((slot) => {
                const options = [...new Set(template.configurations.map((item) => item.modules[slot]))];
                return <label key={slot}>{labels[slot]}
                  {options.length === 1 ? <span className="fixed">{moduleName(options[0])}</span>
                    : <select aria-label={labels[slot]} value={configuration.modules[slot]} disabled={busy} onChange={(event) => {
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
          </div>
          <div className="export-panel">
            <div className="section-heading run-heading">
              <h3 id="export-heading" tabIndex={-1}>Run your project</h3>
              <a href="?view=docs#docs-run" onClick={navigate}>Setup guide</a>
            </div>
            <SetupPanel startup={setup.startup} environment={setup.environment} />
            <div className="action-row download-actions">
              <button className="primary download" type="button" onClick={download} disabled={busy || needsReview}>
                {busy === 'download' ? 'Preparing ZIP…' : 'Download project ZIP'}
              </button>
              <button className="secondary" type="button" disabled={busy || needsReview} onClick={async () => {
                if (fileList) return setFileList(null);
                setBusy('files');
                setError('');
                try {
                  const files = await prepareProject(configuration.id, tasks);
                  setFileList([...files.keys(), projectPlanPath]);
                }
                catch (error) { setError(error instanceof Error ? error.message : 'Unable to preview files.'); }
                finally { setBusy(null); }
              }}>{busy === 'files' ? 'Preparing file tree…' : fileList ? 'Hide file tree' : 'Preview file tree'}</button>
            </div>
            {fileList && <pre className="guide" aria-label="Archive file tree">{fileList.join('\n')}</pre>}
            {needsReview && <p className="note" role="status">Confirm or remove carried tasks in the AI handoff before downloading.</p>}
          </div>
        </div>
        {activeRequirements.length > 0 && <BriefReview key={JSON.stringify([activeRequirements, configuration.id])}
          coverage={requirementCoverage(resolved, activeRequirements)}
          features={workingFeatures(resolved)} disabled={!canPrefillTask} onTask={prefillTask} />}
        <details className="handoff" ref={handoffDetails}>
          <summary>Review AI handoff</summary>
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
                <button type="button" disabled={Boolean(busy) || editingTask !== null} onClick={() => setTasks(tasks.map((entry, item) => item === index
                  ? { ...entry, area: contexts.some(({ id }) => id === entry.area) ? entry.area : contexts[0]?.id, review: true } : entry))}>
                  Confirm task {index + 1} for this configuration
                </button>
              </div>}
              <button type="button" disabled={Boolean(busy) || editingTask !== null} aria-label={`Edit task ${index + 1}`} onClick={() => {
                setEditingTask(index);
                setArea(task.area);
                setTaskText(task.text);
                setTaskChecks(task.checks.join('\n'));
                requestAnimationFrame(() => document.getElementById('remaining-task')?.focus());
              }}>Edit</button>
              <button type="button" disabled={Boolean(busy) || editingTask !== null} aria-label={`Remove task ${index + 1}`} onClick={() => {
                setTasks(tasks.filter((_, item) => item !== index));
                setEstimate(null);
              }}>Remove</button>
            </li>)}
          </ol>}
          {(tasks.length < 8 || editingTask !== null) && <form className="task-form" onSubmit={(event) => {
            event.preventDefault();
            if (!taskText.trim() || checksInvalid) return;
            const reviewed = { area: selectedArea, text: taskText.trim(), checks };
            setTasks(editingTask === null ? [...tasks, reviewed] : tasks.map((task, index) => index === editingTask ? reviewed : task));
            resetTaskForm();
            setEstimate(null);
          }}>
            <label>Relevant area <select value={selectedArea} onChange={(event) => setArea(event.target.value)} disabled={busy}>
              {contexts.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>Remaining task <textarea id="remaining-task" rows={3} maxLength={700} required disabled={busy} value={taskText}
              onChange={(event) => setTaskText(event.target.value)} /></label>
            <label>Acceptance checks (optional, one per line) <textarea rows={3} maxLength={2407} disabled={busy} value={taskChecks}
              aria-invalid={checksInvalid} aria-describedby={checksInvalid ? 'invalid-checks' : undefined}
              onChange={(event) => setTaskChecks(event.target.value)} /></label>
            {checksInvalid && <p id="invalid-checks" className="error" role="alert">Enter up to eight checks with at most 300 characters per line.</p>}
            <div className="action-row">
              <button type="submit" className="primary" disabled={busy || !taskText.trim() || checksInvalid}>
                {editingTask === null ? 'Add reviewed task' : 'Save reviewed task'}
              </button>
              {editingTask !== null && <button type="button" className="secondary" onClick={resetTaskForm}>Cancel edit</button>}
            </div>
          </form>}
          {tasks.length > 0 && <div className="task-preview">
            <label>Task to preview <select value={selectedPromptIndex} onChange={(event) => setPromptIndex(Number(event.target.value))}>
              {tasks.map(({ text }, index) => <option key={index} value={index}>Task {index + 1} · {text.slice(0, 55)}</option>)}
            </select></label>
            <button type="button" disabled={busy || needsReview} onClick={previewTask}>Preview selected task and tokens</button>
            {promptPreview?.key === handoffKey && <>
              <p role="status">{promptPreview.tokens.toLocaleString()} estimated input tokens for this guide and task (o200k_base).</p>
              <details><summary>AGENTS.md for this task</summary><pre className="guide" aria-label="Selected task agent guide">{promptPreview.agents}</pre></details>
              <pre className="guide" aria-label="Selected task prompt">{promptPreview.prompt}</pre>
              <button type="button" disabled={busy} onClick={downloadTask}>Download selected handoff</button>
            </>}
          </div>}
          <button type="button" onClick={estimateTokens} disabled={busy || needsReview}>{busy === 'estimate' ? 'Estimating…' : 'Estimate input tokens'}</button>
          {estimate !== null && <p role="status">{estimate.toLocaleString()} handoff input tokens (o200k_base estimate).</p>}
        </details>
        <section className="build-checklist" aria-labelledby="checklist-heading">
          <h3 id="checklist-heading" tabIndex={-1}>Build checklist</h3>
          <SetupChecklist setup={setup} completed={completedSetup} onToggle={toggleSetupStep}
            onTask={prefillTask} taskDisabled={!canPrefillTask} />
          <details><summary>Preview PROJECT_PLAN.md</summary><pre className="guide" aria-label="Build checklist preview">{plan}</pre></details>
        </section>
        <div className="build-feedback">
          {busy && <p role="status">{busy === 'download' ? 'Building the ZIP in your browser…' : busy === 'estimate' ? 'Counting handoff input tokens…' : 'Reading the archive file list…'}</p>}
          {status && <p className="notice" role="status">{status}</p>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </div>
    </div>
    </main>
    <footer>
      {!outsideBuilder && <a href={feedback.href}>Give feedback on this configuration</a>}
      <a href="./benchmark-results.json">Offline benchmark results</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits">GitHub source</a>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits/releases/latest">Latest release</a>
      <a href="./third-party-notices.txt">Third-party notices</a>
    </footer>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
