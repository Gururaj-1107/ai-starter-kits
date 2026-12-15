import React, { useEffect, useRef, useState } from 'react';
import { needsSpecificTask } from '../catalog/prompt-guidance.mjs';
import { createHandoff } from '../catalog/handoff.mjs';
import { CopyPrompt } from './copy-prompt.jsx';
import { QuickReview } from './first-task.jsx';
import { DeliveryPanel } from './delivery-panel.jsx';
import { deliveryStatus, editDeliveryTask, newDeliveryTask, removeDeliveryTask } from './delivery-plan.mjs';
import { projectSetup } from './project-setup.mjs';
import { routeHref } from './routes.mjs';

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

export default function WorkspaceTasks({ resolved, projectName, busy, editor, actions, navigate, focusTask }) {
  const { configuration, template } = resolved;
  const setup = projectSetup(resolved);
  const panel = useRef(null);
  useEffect(() => {
    if (focusTask) {
      panel.current.open = true;
      panel.current.querySelector('.pending-review select, #remaining-task')?.focus();
    }
  }, [focusTask]);
  const { tasks, taskText, taskChecks, contexts, selectedArea, editingTask, checks, checksInvalid, needsReview, canPrefillTask,
    guide, estimate, selectedPromptIndex, promptPreview, handoffKey, taskBudget, taskExcerpts } = editor;
  const { setBusy, setError, prepareProject, prefillTask,
    setGuide, setTasks, setEditingTask, setArea, setTaskText, setTaskChecks, resetTaskForm, setEstimate, setPromptIndex, previewTask,
    downloadTask, estimateTokens, setTaskBudget, setTaskExcerpts } = actions;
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
  return <div className="configure">
    <details className="handoff" ref={panel}>
      <summary>Project tasks for {template.name}</summary>
      <p>Review changes for <code>{configuration.id}</code> before including them in the ZIP. <a href={routeHref('build', { configuration: configuration.id }, 'export-heading')} onClick={navigate}>Return to download</a></p>
      {tasks.length > 0 && !needsReview && editingTask === null && <QuickReview key={JSON.stringify([configuration.id,tasks,selectedPromptIndex,projectName])}
        configuration={configuration.id} tasks={tasks} selected={selectedPromptIndex} resolved={resolved}
        states={states} prepare={prepareProject} name={projectName}/>}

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
    </details>
  </div>;
}
