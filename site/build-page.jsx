import {QuickReview} from './first-task.jsx';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { needsSpecificTask, starterPrompt } from '../catalog/prompt-guidance.mjs';
import { workingFeatures, createHandoff } from '../catalog/handoff.mjs';
import { requirementCoverage } from '../catalog/recommend-project.mjs';
import { slots } from '../catalog/schema.mjs';
import { projectSetup } from './project-setup.mjs';
import { SetupPanel, SetupHelp } from './setup-panel.jsx';
import './catalog-gallery.css';
import { BriefReview } from './brief-review.jsx';
import { projectPlanPath } from './project-plan.mjs';
import { routeHref, siteHref } from './routes.mjs';
import { DeliveryPanel } from './delivery-panel.jsx';
import { QualityBadge } from './quality-score';
import { starterQuality } from './template-quality.mjs';
import { deliveryPath, deliveryStatus, editDeliveryTask, newDeliveryTask, removeDeliveryTask } from './delivery-plan.mjs';

const DecisionWalkthrough = lazy(() => import('./decision-walkthrough.jsx'));
const walkthroughStarters = new Set(['study-planner', 'classroom-quiz', 'publishing-desk']);
const labels = {
  frontend: 'Frontend', backend: 'Backend', database: 'Database', auth: 'Authentication',
  chatbot: 'Chatbot', deployment: 'Deployment', 'react-vite': 'React + Vite', express: 'Express', sqlite: 'SQLite',
  'local-ai': 'Ollama (optional)', 'no-auth': 'None', 'better-auth': 'Better Auth', 'no-chatbot': 'None', 'article-qa': 'Article Q&A',
  postgres: 'PostgreSQL', 'better-auth-pg': 'Better Auth',
  local: 'Local Node.js', 'docker-compose': 'Docker Compose',
};
const moduleName = (reference) => labels[reference.split('@')[0]] ?? reference;

const stackIcons = {
  frontend: <>
    <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" />
    {[0, 60, 120].map(angle =>
      <ellipse key={angle} cx="12" cy="12" rx="11" ry="4.2" transform={`rotate(${angle} 12 12)`} />
    )}
  </>,
  backend: <path d="M2 12h9a4.5 5 0 1 0-1 3.2M13 7l9 10m0-10-9 10" />,
  database: <>
    <ellipse cx="12" cy="5.5" rx="8.5" ry="3.5" />
    <path d="M3.5 5.5v13c0 4.6 17 4.6 17 0v-13M3.5 12c0 4.6 17 4.6 17 0" />
  </>,
  auth: <path d="M12 2 3.5 5v6c0 5 4.6 9 8.5 11 3.9-2 8.5-6 8.5-11V5L12 2ZM8 12l3 3 5-6" />,
  chatbot: <path d="M4 17a8 8 0 0 1-1-4V9a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v4a6 6 0 0 1-6 6H9l-5 3v-5ZM8 11h.1m3.9 0h.1m3.9 0h.1" />,
  local: <path d="M12 1 2.5 6.5v11L12 23l9.5-5.5v-11L12 1ZM8.5 15V9l7 6V9" />,
  'docker-compose': <path d="M2 13h16c3 0 3-2 4-2-1 6-5 9-11 9-5 0-8-2-9-7ZM4 13V9h12v4M8 9V5h4v8M8 9v4" />,
};

function StackIcon({ slot, technology }) {
  return <svg aria-hidden="true" className={`stack-icon stack-${technology}`} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {stackIcons[technology] ?? stackIcons[slot]}
  </svg>;
}

function StackSummary({ modules }) {
  return <dl className="tech-stack" aria-label="Tech Stack">
    {modules.map(({ slot, values }) => {
      const reference = values[0];
      const technology = reference.split('@')[0];
      if (technology === 'no-chatbot' || technology === 'no-auth') return null;
      return <div key={slot}>
        <dt><StackIcon slot={slot} technology={technology} />{labels[slot]}</dt>
        <dd>{moduleName(reference)}</dd>
      </div>;
    })}
  </dl>;
}

function ScreenshotPreview({ template: { id, name, presentation } }) {
  const dialog = useRef(null);
  const image = siteHref(presentation.screenshot);
  return <>
    <button type="button" className="catalog-gallery-media" data-starter={id} aria-haspopup="dialog" aria-label={`Open full screenshot of ${name}`}
      onClick={() => dialog.current.showModal()}>
      <img src={image} alt={presentation.alt} />
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
      </svg>
    </button>
    <dialog ref={dialog} className="screenshot-dialog" aria-label={`Screenshot of ${name}`}>
      <form method="dialog"><button type="submit" className="secondary">Close screenshot</button></form>
      <img src={image} alt={presentation.alt} loading="lazy" />
      <p>{presentation.demo}</p>
    </dialog>
  </>;
}

function CopyPrompt({ prompt, text, label, disabled }) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage('Prompt copied.');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(text.current);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      setMessage('Prompt selected. Use your device’s copy command.');
    }
  }
  return <>
    <button className="primary" type="button" onClick={copy} disabled={disabled}>{label}</button>
    <span role="status">{message}</span>
  </>;
}

function StarterPrompt({ resolved }) {
  const text = useRef(null);
  const prompt = starterPrompt(resolved);
  return <section className="starter-prompt" aria-labelledby="prompt-heading">
    <h3 id="prompt-heading">Starter prompt</h3>
    <p ref={text}>{prompt}</p>
    <div className="action-row">
      <CopyPrompt prompt={prompt} text={text} label="Copy prompt" />
    </div>
  </section>;
}

function PromptOutput({ preview, overBudget, busy, download }) {
  const text = useRef(null);
  return <>
    <div className="action-row">
      <CopyPrompt prompt={preview.prompt} text={text} label="Copy task instructions" disabled={busy || overBudget} />
      <button type="button" disabled={busy || overBudget} onClick={download}>Download selected handoff</button>
    </div>
    <p>This is the full task. If your agent can read the extracted project, choose Review project and first prompt for a shorter alternative. Choose one prompt to avoid repeating context.</p>
    <pre ref={text} className="guide" tabIndex={0} aria-label="Selected task prompt">{preview.prompt}</pre>
    <p role="status">{preview.tokens.toLocaleString()} estimated input tokens for this guide and task (o200k_base).</p>
    {overBudget && <p>Remove excerpts or raise the budget under Advanced options to export this prompt.</p>}
    <details><summary>AGENTS.md for this task</summary><pre className="guide" aria-label="Selected task agent guide">{preview.agents}</pre></details>
  </>;
}

export function BuildPage({ project, editor, actions, navigate, revealSection }) {
  const setup = projectSetup(project.resolved);
  const { resolved, activeRequirements, eligible, liveDemo, projectName, busy, status, error, linkStatus, fileList } = project;
  const { template, configuration } = resolved;
  const configurable = template.configurations.length > 1;
  const modules = slots.map(slot => ({
    slot, values: [...new Set(template.configurations.map(preset => preset.modules[slot]))],
  }));
  const featureLabels = new Map(project.features.map(feature => [feature.id, feature.label]));
  const choices = modules.filter(({ values }) => values.length > 1);
  const { tasks, taskText, taskChecks, contexts, selectedArea, editingTask, checks, checksInvalid, needsReview, canPrefillTask,
    handoffDetails, guide, estimate, selectedPromptIndex, promptPreview, handoffKey, walkthrough, taskBudget, taskExcerpts } = editor;
  const { select, copyConfiguration, setProjectName, compatible, download, setFileList, setBusy, setError, prepareProject, prefillTask,
    setGuide, setTasks, setEditingTask, setArea, setTaskText, setTaskChecks, resetTaskForm, setEstimate, setPromptIndex, previewTask,
    downloadTask, estimateTokens, setWalkthrough, setTaskBudget, setTaskExcerpts } = actions;
  const [sourcePreview, setSourcePreview] = useState(null);
  const selectedTask = tasks[selectedPromptIndex];
  const vague = taskText.trim() && needsSpecificTask(taskText);
  const example = setup.workflow?.task?.text || 'Add a printable summary of the selected records.';
  const states = deliveryStatus(tasks);
  const blocked = selectedTask && ['blocked','review'].includes(states.get(selectedTask.id));
  const context = contexts.find(({ id }) => id === selectedTask?.area) ?? contexts[0];
  const sources = sourcePreview?.configuration === configuration.id ? sourcePreview.files : null;
  const evidence = context?.tests ?? [];
  function chooseTask(id) {
    setPromptIndex(Math.max(0, tasks.findIndex((task) => task.id === id)));
    setTaskExcerpts([]);
  }
  useEffect(() => {
    if (!document.getElementById('configure-panel')?.closest('[hidden]')) {
      revealSection(location.hash.slice(1) || 'configure-heading', !location.hash);
    }
  }, []);
  return <section aria-labelledby="configure-heading" className="configure" id="configure-panel">
    <a className="back-to-catalog" href={routeHref('catalog')} onClick={navigate}>← Back to catalog</a>
    <div className="configuration-intro" key={template.id}>
      <div className="configuration-summary">
        <h1 id="configure-heading" tabIndex={-1}><span className="sr-only">Configure </span>{template.name}</h1>
        <div className="template-meta">
          {template.discovery?.genre && <span>{template.discovery.genre}</span>}
          <QualityBadge score={starterQuality(template)} />
        </div>
        <p className="template-summary">{template.description}</p>
        <div className="detail-actions">
          {liveDemo && <a className="primary"
            href={routeHref('demo', { starter: template.id })} aria-label={`Try the ${template.name} demo`} onClick={navigate}>
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
              <path d="M3 2.7a1 1 0 0 1 1.5-.87l9 5.3a1 1 0 0 1 0 1.74l-9 5.3A1 1 0 0 1 3 13.3Z" />
            </svg>
            Try live demo
          </a>}
          <a className={liveDemo ? 'secondary' : 'primary'} href="#export-heading">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
            Download options
          </a>
          {walkthroughStarters.has(template.id) && <button type="button" className="text-button" id="try-walkthrough"
            aria-expanded={walkthrough === template.id} onClick={() => setWalkthrough(template.id)}>Try sample walkthrough</button>}
        </div>
      </div>
      {template.presentation && <figure className="template-preview">
        <ScreenshotPreview template={template} />
      </figure>}
    </div>
    {walkthrough === template.id && <Suspense fallback={<p role="status">Opening walkthrough…</p>}>
      <DecisionWalkthrough key={template.id} starter={template.id} close={() => {
        setWalkthrough(null);
        requestAnimationFrame(() => document.getElementById('try-walkthrough')?.focus());
      }} useStarter={() => { setWalkthrough(null); revealSection('customize-heading'); }} />
    </Suspense>}
    <section className="configuration-steps" id="export-heading" tabIndex={-1} aria-label="Download and setup">
      <div className="configuration-controls">
        <div className="configuration-heading"><h3 id="customize-heading" tabIndex={-1}>{configurable ? 'Customize configuration' : 'Tech Stack'}</h3>
          <button type="button" className="text-button" aria-label="Copy configuration link" onClick={copyConfiguration}>Copy link</button></div>
        <StackSummary modules={modules.filter(({ values }) => values.length === 1)} />
        <label className="project-name">Project name <input value={projectName} maxLength={80} placeholder={template.name}
          onChange={(event) => setProjectName(event.target.value)} /></label>
        {!eligible &&
          <p role="status" className="note">This preset does not meet the required setup in Compare. <a href={routeHref('compare')} onClick={navigate}>Review requirements</a></p>}
        {linkStatus && <p className="notice" role="status">{linkStatus}</p>}
        {configurable && <div className="preset-heading">
          <strong>{choices.length ? 'Tested configurations' : 'Choose a feature set'}</strong>
          <button type="button" className="text-button" disabled={busy || configuration.id === template.defaultConfiguration}
            onClick={() => select(template.defaultConfiguration)}>Reset to default</button>
        </div>}
        {configurable && <div className={'configuration-presets' + (choices.length ? '' : ' feature-presets')} role="group" aria-label="Tested configurations">
          {template.configurations.map((preset) => {
            const { deployment, database, auth, chatbot } = preset.modules;
            const additions = (preset.features ?? []).map(ref => featureLabels.get(ref.split('@')[0]));
            const extras = [...additions, moduleName(database), auth.startsWith('no-auth@') ? 'No sign-in' : moduleName(auth),
              ...(chatbot.startsWith('no-chatbot@') ? [] : [moduleName(chatbot)])];
            return <button key={preset.id} type="button" aria-pressed={preset.id === configuration.id} disabled={busy} onClick={() => { if (configuration.id !== preset.id) select(preset.id); }}>
              <strong>{choices.length ? moduleName(deployment) : additions.join(' + ') || 'Core app'}</strong>
              {choices.length > 0 && <span>{extras.join(' · ')}</span>}
            </button>;
          })}
        </div>}
        {choices.length > 0 && <div className="options">
          {choices.map(({ slot, values }) => <label key={slot}>{labels[slot]}
            <select aria-label={labels[slot]} value={configuration.modules[slot]} disabled={busy} onChange={(event) => {
              const next = compatible(slot, event.target.value);
              if (next) select(next.id);
            }}>
              {values.map(value => {
                const enabled = compatible(slot, value);
                return <option key={value} value={value} disabled={!enabled}>
                  {moduleName(value)}{!enabled && ' (incompatible)'}
                </option>;
              })}
            </select>
          </label>)}
        </div>}
        {template.id === 'tracker' && <p className="note">Docker Compose requires Better Auth.</p>}
        {template.id === 'help-desk' && <p className="note">Docker Compose requires Article Q&A.</p>}
        <div className="export-summary" aria-live="polite">
          <strong>In your ZIP</strong>
          <span>{configuration.id}.zip</span>
          <span>{resolved.features.length ? resolved.features.map(f=>f.label).join(' + ') : moduleName(configuration.modules.deployment)}
            {' / '}{configuration.modules.auth.startsWith('no-auth@') ? 'No sign-in' : moduleName(configuration.modules.auth)}
            {' / '}{tasks.length ? tasks.length+' task'+(tasks.length===1?'':'s') : 'No custom tasks'}</span>
        </div>
        <div className="action-row download-actions">
          <button className="primary download" type="button" onClick={download} disabled={busy || needsReview}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
            {busy === 'download' ? 'Preparing ZIP…' : 'Download project ZIP'}
          </button>
          <button className="text-button" type="button" disabled={busy || needsReview} onClick={async () => {
            if (fileList) return setFileList(null);
            setBusy('files');
            setError('');
            try {
              const files = await prepareProject(configuration.id, tasks);
              setFileList([...files.keys(), projectPlanPath, ...(tasks.length ? [deliveryPath] : [])]);
            }
            catch (error) { setError(error instanceof Error ? error.message : 'Unable to preview files.'); }
            finally { setBusy(null); }
          }}>{busy === 'files' ? 'Preparing file tree…' : fileList ? 'Hide file tree' : 'Preview file tree'}</button>
        </div>
        {fileList && <pre className="guide" aria-label="Archive file tree">{fileList.join('\n')}</pre>}
        {(editingTask!==null || taskText.trim() || taskChecks.trim()) && <p className="note" role="status">
          Unsaved task edits are outside the ZIP. Finish the task under Manage delivery tasks to include them.
        </p>}
        {needsReview && <p className="note" role="status">Confirm or remove carried tasks under Manage delivery tasks before downloading.</p>}
      </div>
      <SetupPanel key={configuration.id} setup={setup} resolved={resolved} navigate={navigate} />
      <StarterPrompt key={'prompt-'+configuration.id} resolved={resolved} />
      <SetupHelp key={'help-'+configuration.id} setup={setup} resolved={resolved} />
    </section>
    {activeRequirements.length > 0 && <BriefReview key={JSON.stringify([activeRequirements, configuration.id])}
      coverage={requirementCoverage(resolved, activeRequirements)}
      features={workingFeatures(resolved)} disabled={!canPrefillTask} onTask={prefillTask} />}
    <div id="delivery-heading">
        {tasks.length>0&&!needsReview&&editingTask===null&&<QuickReview key={JSON.stringify([configuration.id,tasks,selectedPromptIndex,projectName])}
          configuration={configuration.id} tasks={tasks} selected={selectedPromptIndex} resolved={resolved}
          states={states} prepare={prepareProject} name={projectName}/>}

      <details className="handoff" ref={handoffDetails}>
        <summary>Manage delivery tasks</summary>
        <button type="button" disabled={busy} onClick={() => setGuide(guide ? '' : createHandoff(resolved, []).agents)}>{guide ? 'Hide guide' : 'Preview AGENTS.md'}</button>
        {guide && <pre className="guide" aria-label="AGENTS.md preview">{guide}</pre>}
        {tasks.length > 0 && <ol className="reviewed" aria-label="Reviewed tasks">
          {tasks.map((task, index) => <li key={`${index}-${task.text}`}>
            <span>{task.text}</span>
            {task.review === false && <div className="pending-review">
              {task.checks.length > 0 && <ul>{task.checks.map((check, item) => <li key={item}>{check}</li>)}</ul>}
              <label>Area for task {index + 1} <select value={contexts.some(({ id }) => id === task.area) ? task.area : contexts[0]?.id}
                onChange={(event) => setTasks(editDeliveryTask(tasks, task.id, { area: event.target.value }))}>
                {contexts.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select></label>
              <button type="button" disabled={Boolean(busy) || editingTask !== null} onClick={() => setTasks(editDeliveryTask(tasks, task.id, {
                area: contexts.some(({ id }) => id === task.area) ? task.area : contexts[0]?.id, review: true,
              }))}>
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
              setTasks(removeDeliveryTask(tasks, task.id));
              setTaskExcerpts([]);
              setEstimate(null);
            }}>Remove</button>
          </li>)}
        </ol>}
        {(tasks.length < 8 || editingTask !== null) && <form className="task-form" onSubmit={(event) => {
          event.preventDefault();
          if (!taskText.trim() || vague || checksInvalid) return;
          const reviewed = { area: selectedArea, text: taskText.trim(), checks, review: true };
          const next = editingTask === null ? [...tasks, newDeliveryTask(reviewed)] : editDeliveryTask(tasks, tasks[editingTask].id, reviewed);
          const index = editingTask ?? tasks.length;
          setTasks(next);
          setPromptIndex(index);
          previewTask(next, index, []);
          setTaskExcerpts([]);
          resetTaskForm();
          setEstimate(null);
        }}>
          {setup.workflow && !tasks.length && <div>
            <button type="button" disabled={!canPrefillTask} onClick={() => prefillTask(setup.workflow.task)}>Use suggested first task</button>
          </div>}
          <label>Relevant area <select value={selectedArea} onChange={(event) => setArea(event.target.value)} disabled={busy}>
            {contexts.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <div><label htmlFor="remaining-task">Remaining task</label>
          <textarea id="remaining-task" placeholder={example} aria-invalid={Boolean(vague)} aria-describedby={vague ? 'specific-task' : undefined} rows={3} maxLength={700} required disabled={busy} value={taskText}
            onChange={(event) => setTaskText(event.target.value)} /></div>
          {vague && <p id="specific-task" role="status">Name the feature and what it should do. For example, “{example}”</p>}
          <label>Acceptance checks (optional, one per line) <textarea rows={3} maxLength={2407} disabled={busy} value={taskChecks}
            aria-invalid={checksInvalid} aria-describedby={checksInvalid ? 'invalid-checks' : undefined}
            onChange={(event) => setTaskChecks(event.target.value)} /></label>
          {checksInvalid && <p id="invalid-checks" className="error" role="alert">Enter up to eight checks with at most 300 characters per line.</p>}
          <div className="action-row">
            <button type="submit" className="primary" disabled={busy || !taskText.trim() || Boolean(vague) || checksInvalid}>
              {editingTask === null ? 'Add task' : 'Update task'}
            </button>
            {editingTask !== null && <button type="button" className="secondary" onClick={resetTaskForm}>Cancel edit</button>}
          </div>
        </form>}
        {tasks.length > 0 && <div className="task-preview">
          <label>Task to preview <select disabled={Boolean(busy)} value={selectedPromptIndex} onChange={(event) => chooseTask(tasks[Number(event.target.value)].id)}>
            {tasks.map(({ text }, index) => <option key={index} value={index}>Task {index + 1} · {text.slice(0, 55)}</option>)}
          </select></label>
          <details className="prompt-options"><summary>Advanced options</summary>
            <label>Handoff input budget <select value={taskBudget} onChange={(event) => setTaskBudget(Number(event.target.value))}>
              {[2000,4000,8000,16000].map((budget) => <option key={budget} value={budget}>{budget.toLocaleString('en-US')} estimated tokens</option>)}
            </select></label>
            <button type="button" className="secondary" disabled={busy || blocked || needsReview} onClick={async () => {
              setBusy('files');
              setError('');
              try {
                const { excerptPaths } = await import('./resume-handoff.mjs');
                const files = await prepareProject(configuration.id, []);
                setSourcePreview({ configuration: configuration.id, files: new Map(excerptPaths(files).map((path) => [path, files.get(path)])) });
              } catch { setError('Unable to load starter excerpts.'); }
              finally { setBusy(null); }
            }}>Choose source excerpts</button>
            {sources && <fieldset><legend>Optional starter excerpts</legend>
              {[...new Set([...(context?.sources ?? []), ...evidence])].filter((path) => sources.has(path)).map((path) =>
                <details key={path}><summary>{path}</summary><pre className="guide">{sources.get(path).slice(0,1600)}</pre>
                  <label><input type="checkbox" checked={taskExcerpts.includes(path)}
                    disabled={Boolean(busy) || (!taskExcerpts.includes(path) && taskExcerpts.length === 3)}
                    onChange={(event) => setTaskExcerpts(event.target.checked ? [...taskExcerpts, path] : taskExcerpts.filter((entry) => entry !== path))} />
                    Include {path}</label>
                </details>)}
            </fieldset>}
          </details>
          {blocked && <p>Check the delivery plan for prerequisites before exporting this task.</p>}
          {busy === 'estimate' && <p role="status">Preparing prompt and counting tokens…</p>}
          {editingTask !== null ? <p>Update the task to see the revised prompt.</p> :
            !blocked && !needsReview && promptPreview?.key === handoffKey
              ? <PromptOutput key={handoffKey} preview={promptPreview} overBudget={promptPreview.tokens > taskBudget}
                  busy={Boolean(busy)} download={downloadTask} />
              : <button type="button" disabled={Boolean(busy) || needsReview || blocked} onClick={() => previewTask()}>Preview prompt</button>}
        </div>}
        <button type="button" onClick={estimateTokens} disabled={busy || needsReview}>{busy === 'estimate' ? 'Estimating…' : 'Estimate input tokens'}</button>
        {estimate !== null && <p role="status">{estimate.toLocaleString()} handoff input tokens (o200k_base estimate).</p>}
      </details>
      <DeliveryPanel configuration={configuration.id} tasks={tasks} selected={selectedTask?.id} setTasks={setTasks} onSelect={chooseTask}
        evidence={evidence} disabled={Boolean(busy) || editingTask !== null} onImport={(file) => {
          const allowed = new Set(contexts.map(({ id }) => id));
          const imported = file.tasks.reduce((current, task) => allowed.has(task.area) ? current
            : editDeliveryTask(current, task.id, { area: contexts[0]?.id ?? '', review: false }), file.tasks);
          setTasks(imported);
          setPromptIndex(Math.max(0, file.tasks.findIndex(({ id }) => id === file.selected)));
          setTaskExcerpts([]);
          setEstimate(null);
          resetTaskForm();
        }} />
    </div>
    <div className="build-feedback">
      {busy && <p role="status">{busy === 'download' ? 'Building the ZIP in your browser…' : busy === 'estimate' ? 'Counting handoff input tokens…' : 'Reading the archive file list…'}</p>}
      {status && <p className="notice" role="status">{status}</p>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
