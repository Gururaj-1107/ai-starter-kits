import {Flow,hasFlow} from './flow19.jsx';
import Composer from './composer.jsx';
import Review from './review19.jsx';
import FirstRun from './first-run.jsx';
import {MobileExport,Journey,HealthGuide} from './journey.jsx';
import { CopyPrompt } from './copy-prompt.jsx';
import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { starterPrompt } from '../catalog/prompt-guidance.mjs';
import { workingFeatures } from '../catalog/handoff.mjs';
import { requirementCoverage } from '../catalog/recommend-project.mjs';
import { slots } from '../catalog/schema.mjs';
import { projectSetup } from './project-setup.mjs';
import { SetupPanel, SetupHelp } from './setup-panel.jsx';
import { ScreenshotPreview } from './screenshot-preview.jsx';
import { BriefReview } from './brief-review.jsx';
import { routeHref } from './routes.mjs';
import { QualityBadge } from './quality-score';
import { starterQuality } from './template-quality.mjs';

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
  const { tasks, pendingEdits, needsReview, canPrefillTask, walkthrough } = editor;
  const { select, copyConfiguration, setProjectName, compatible, download, setFileList, setBusy, setError, prepareProject, prefillTask, setWalkthrough } = actions;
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
        <div id="starter-technology" className="template-meta">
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
    <Journey trial={hasFlow(template.id)} name={template.name} summary={configuration.id}/>
    <Flow key={template.id} id={template.id} apply={prefillTask} disabled={!canPrefillTask}/>
      <details className="module-map">
        <summary>See how your stack connects</summary>
        <div className="module-flow" key={configuration.id}>
          {['frontend','backend','database','auth','chatbot','deployment'].map(slot=>
            <div key={slot}><small>{slot}</small><strong>{moduleName(configuration.modules[slot])}</strong></div>)}
        </div>
        <p>The frontend calls the backend. The backend manages storage, sign-in and any enabled chatbot. Deployment controls how these components run.</p>
      </details>
    <section className="configuration-steps"  id="export-heading" tabIndex={-1} aria-label="Download and setup">
      <div className="configuration-controls">
        <div className="configuration-heading"><h3 id="customize-heading" tabIndex={-1}>{configurable ? 'Customize configuration' : 'Tech Stack'}</h3>
          <button type="button" className="text-button" aria-label="Copy configuration link" onClick={copyConfiguration}>Copy link</button></div>
        <StackSummary modules={modules.filter(({ values }) => values.length === 1)} />
        <label className="project-name">Project name <input value={projectName} maxLength={80} placeholder={template.name}
          onChange={(event) => setProjectName(event.target.value)} /></label>
        {!eligible &&
          <p role="status" className="note">This preset does not meet the required setup in Compare. <a href={routeHref('compare')} onClick={navigate}>Review requirements</a></p>}
        {linkStatus && <p className="notice" role="status">{linkStatus}</p>}
        <Composer key={template.id} project={project} actions={actions} canPrefillTask={canPrefillTask}/>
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
        <details><summary>Before you download</summary>
          <p>{template.description} Includes the selected configuration, source, setup guide and tests. Preview the file tree below.</p>
          <p>{tasks.length} reviewed tasks travel as instructions. You still need to set up, run and verify the application.</p>
        </details>
        <div className="export-summary"  aria-live="polite">
          <strong>In your ZIP</strong>
          <span>{configuration.id}.zip</span>
          <span>{resolved.features.length ? resolved.features.map(f=>f.label).join(' + ') : moduleName(configuration.modules.deployment)}
            {' / '}{configuration.modules.auth.startsWith('no-auth@') ? 'No sign-in' : moduleName(configuration.modules.auth)}
            {tasks.length > 0 && ' / '+tasks.length+' task'+(tasks.length===1?'':'s')}</span>
        </div>
        <Review key={JSON.stringify([configuration.id,projectName,tasks,project.selectedPromptIndex])} make={project.makeFiles} blocked={needsReview||pendingEdits} summary={configuration.id+' · '+tasks.length+' custom tasks · '+modules.map(m=>moduleName(configuration.modules[m.slot])).join(' / ')}/>
        <div id="export19" className="action-row download-actions">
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
              const files = await project.makeFiles();
              setFileList([...files.keys()]);
            }
            catch (error) { setError(error instanceof Error ? error.message : 'Unable to preview files.'); }
            finally { setBusy(null); }
          }}>{busy === 'files' ? 'Preparing file tree…' : fileList ? 'Hide file tree' : 'Preview file tree'}</button>
        </div>
        {fileList && <pre className="guide" aria-label="Archive file tree">{fileList.join('\n')}</pre>}
        {pendingEdits && !needsReview && <p className="note" role="status">
          Unfinished edits in <a href={routeHref('saved', {}, 'project-tasks')} onClick={navigate}>My workspace</a> are excluded from this ZIP.
        </p>}
        {needsReview && <p className="note" role="status">Review carried tasks in <a href={routeHref('saved', {}, 'project-tasks')} onClick={navigate}>My workspace</a> before downloading.</p>}
      </div>
      <FirstRun key={configuration.id} resolved={resolved}/>
      <SetupPanel key={configuration.id} setup={setup} resolved={resolved} navigate={navigate} />
      <StarterPrompt key={'prompt-'+configuration.id} resolved={resolved} />
      <HealthGuide key={'health-'+configuration.id}/>
      <SetupHelp key={'help-'+configuration.id} setup={setup} resolved={resolved} />
    </section>
    {activeRequirements.length > 0 && <BriefReview key={JSON.stringify([activeRequirements, configuration.id])}
      coverage={requirementCoverage(resolved, activeRequirements)}
      features={workingFeatures(resolved)} disabled={!canPrefillTask} onTask={prefillTask} />}
    <MobileExport name={configuration.id}/>
    <div className="build-feedback">
      {busy && <p role="status">{busy === 'download' ? 'Building the ZIP in your browser…' : busy === 'estimate' ? 'Counting handoff input tokens…' : 'Reading the archive file list…'}</p>}
      {status && <p className="notice" role="status">{status}</p>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
