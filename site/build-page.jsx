import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { needsSpecificTask, starterPrompt } from '../catalog/prompt-guidance.mjs';
import { workingFeatures, createHandoff } from '../catalog/handoff.mjs';
import { requirementCoverage } from '../catalog/recommend-project.mjs';
import { slots } from '../catalog/schema.mjs';
import { projectSetup } from './project-setup.mjs';
import { SetupPanel } from './builder';
import { stackLabel } from './catalog-view';
import { BriefReview } from './brief-review.jsx';
import { RunGuide } from './diagnostics.jsx';
import { SetupChecklist } from './setup-checklist.jsx';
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
  'local-ai': 'Local AI (optional Ollama)', 'no-auth': 'None', 'better-auth': 'Better Auth', 'no-chatbot': 'None', 'article-qa': 'Article Q&A',
  postgres: 'PostgreSQL', 'better-auth-pg': 'Better Auth',
  local: 'Local Node.js', 'docker-compose': 'Docker Compose',
};
const moduleName = (reference) => labels[reference.split('@')[0]] ?? reference;

function ScreenshotPreview({ name, presentation }) {
  const dialog = useRef(null);
  const image = siteHref(presentation.screenshot);
  return <>
    <button type="button" aria-haspopup="dialog" aria-label={`Open full screenshot of ${name}`}
      onClick={() => dialog.current.showModal()}>
      <img src={image} alt={presentation.alt} loading="lazy" />
    </button>
    <dialog ref={dialog} className="screenshot-dialog" aria-label={`Screenshot of ${name}`}>
      <form method="dialog"><button type="submit" className="secondary">Close screenshot</button></form>
      <img src={image} alt={presentation.alt} loading="lazy" />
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
  return <section className="build-checklist starter-prompt" aria-labelledby="prompt-heading">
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
    <p>Paste this prompt into your coding tool with the extracted project open. The project ZIP includes the guide and your reviewed prompts.</p>
    <pre ref={text} className="guide" tabIndex={0} aria-label="Selected task prompt">{preview.prompt}</pre>
    <p role="status">{preview.tokens.toLocaleString()} estimated input tokens for this guide and task (o200k_base).</p>
    {overBudget && <p>Remove excerpts or raise the budget under Advanced options to export this prompt.</p>}
    <details><summary>AGENTS.md for this task</summary><pre className="guide" aria-label="Selected task agent guide">{preview.agents}</pre></details>
  </>;
}

export function BuildPage({ project, editor, actions, navigate, revealSection }) {
  const setup = projectSetup(project.resolved);
  const { resolved, plan, completedSetup, activeRequirements, eligible, liveDemo, projectName, busy, status, error, linkStatus, fileList } = project;
  const { template, configuration } = resolved;
  const { tasks, taskText, taskChecks, contexts, selectedArea, editingTask, checks, checksInvalid, needsReview, canPrefillTask,
    handoffDetails, guide, estimate, selectedPromptIndex, promptPreview, handoffKey, walkthrough, taskBudget, taskExcerpts } = editor;
  const { select, copyConfiguration, setProjectName, compatible, download, setFileList, setBusy, setError, prepareProject, prefillTask,
    setGuide, setTasks, setEditingTask, setArea, setTaskText, setTaskChecks, resetTaskForm, setEstimate, setPromptIndex, previewTask,
    downloadTask, estimateTokens, toggleSetupStep, setWalkthrough, setTaskBudget, setTaskExcerpts } = actions;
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
    <nav className="project-steps" aria-label="Project steps">
      <a href={routeHref('compare')} onClick={navigate}>Compare</a><a href="#customize-heading">Customize</a><a href="#checklist-heading">Build checklist</a><a href="#delivery-heading">Delivery plan</a>
    </nav>
    <div className="configuration-intro" key={template.id}>
      <div className="configuration-summary">
        <p className="stack-label">{stackLabel(template.stack)}</p>
        <h1 id="configure-heading" tabIndex={-1}>Configure {template.name}</h1>
        <p className="template-summary">{template.description}</p>
        <QualityBadge score={starterQuality(template)} />
        <div className="detail-actions">
          {liveDemo && <a className="secondary demo-link"
            href={routeHref('demo', { starter: template.id })} aria-label={`Try the ${template.name} demo`} onClick={navigate}>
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
        <ScreenshotPreview name={template.name} presentation={template.presentation} />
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
        {!eligible &&
          <p className="note">This preset does not meet the required setup in Compare.</p>}
        {linkStatus && <p className="notice" role="status">{linkStatus}</p>}
        {template.configurations.length > 1 && <div className="configuration-presets" role="group" aria-label="Tested configurations">
          {template.configurations.map((preset) => {
            const { deployment, database, auth, chatbot } = preset.modules;
            const extras = [...(preset.features??[]).map(ref=>ref.split('@')[0]), moduleName(database), auth.startsWith('no-auth@') ? 'No sign-in' : moduleName(auth),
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
          <a href={routeHref('docs', null, '#docs-run')} onClick={navigate}>Setup guide</a>
        </div>
        <RunGuide key={configuration.id} setup={setup} resolved={resolved}/>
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
              setFileList([...files.keys(), projectPlanPath, ...(tasks.length ? [deliveryPath] : [])]);
            }
            catch (error) { setError(error instanceof Error ? error.message : 'Unable to preview files.'); }
            finally { setBusy(null); }
          }}>{busy === 'files' ? 'Preparing file tree…' : fileList ? 'Hide file tree' : 'Preview file tree'}</button>
        </div>
        {fileList && <pre className="guide" aria-label="Archive file tree">{fileList.join('\n')}</pre>}
        {needsReview && <p className="note" role="status">Confirm or remove carried tasks under Manage delivery tasks before downloading.</p>}
      </div>
    </div>
    <StarterPrompt key={configuration.id} resolved={resolved} />
    {activeRequirements.length > 0 && <BriefReview key={JSON.stringify([activeRequirements, configuration.id])}
      coverage={requirementCoverage(resolved, activeRequirements)}
      features={workingFeatures(resolved)} disabled={!canPrefillTask} onTask={prefillTask} />}
    <section className="build-checklist" aria-labelledby="checklist-heading">
      <h3 id="checklist-heading" tabIndex={-1}>Build checklist</h3>
      <SetupChecklist setup={setup} completed={completedSetup} onToggle={toggleSetupStep}
        onTask={prefillTask} taskDisabled={!canPrefillTask} />
      <details><summary>Preview PROJECT_PLAN.md</summary><pre className="guide" aria-label="Build checklist preview">{plan}</pre></details>
    </section>
    <div id="delivery-heading">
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
