import React, { useState } from 'react';
import { createDelivery, deliveryLimit, deliveryStatus, editDeliveryTask, readDelivery } from './delivery-plan.mjs';

const labels = { review: 'Review required', blocked: 'Blocked', ready: 'Ready', verified: 'Verified by you' };

export function DeliveryPanel({ configuration, tasks, selected, setTasks, onSelect, onImport, evidence = [], areaLabels = [], onUse, disabled }) {
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const states = deliveryStatus(tasks);
  const task = tasks.find(({ id }) => id === selected);
  const next = tasks.find(({ id }) => states.get(id) === 'ready');
  const current = task ? states.get(task.id) : null;
  const update = (changes) => {
    setError('');
    try { setTasks(editDeliveryTask(tasks, task.id, changes)); }
    catch (cause) { setError(cause.message); }
  };
  async function download() {
    const { downloadArchive } = await import('./archive.mjs');
    downloadArchive(JSON.stringify(createDelivery(configuration, tasks, selected), null, 2),
      `${configuration}-delivery.json`, 'application/json');
  }
  return <section className="build-checklist delivery-panel" aria-label="Delivery plan">
    <h3>Delivery plan</h3>
    {error && <p role="alert">{error}</p>}
    {!tasks.length ? <p>Add a reviewed task in the AI handoff to start the plan.</p> :
      <>
        {next ? <p><button className="text-button" type="button" disabled={disabled}
          onClick={() => onSelect(next.id)}>Next unblocked task · {next.text}</button></p>
          : <p role="status">{tasks.every(({ id }) => states.get(id) === 'verified') ? 'All tasks verified by you.' : 'Resolve task reviews and prerequisites to continue.'}</p>}
        <label>Delivery task <select value={selected ?? ''} disabled={disabled} onChange={(event) => {
          onSelect(event.target.value);
          setEditing(null);
          setError('');
        }}>
          {!task && <option value="">Choose a task</option>}
          {tasks.map(({ id, text }) => <option key={id} value={id}>{text} · {labels[states.get(id)]}</option>)}
        </select></label>
      </>}
    {task && <>
      <p role="status">Task status · {labels[current]}</p>
      {task.prerequisites.filter((id) => states.get(id) !== 'verified').map((id) => <p key={id}>
        Waiting for {tasks.find((entry) => entry.id === id).text}.
      </p>)}
      {tasks.length > 1 && <fieldset disabled={disabled}>
        <legend>Prerequisites</legend>
        {tasks.filter((entry) => entry.id !== task.id).map(({ id, text }) => <label key={id}>
          <input type="checkbox" checked={task.prerequisites.includes(id)} onChange={(event) => update({
            prerequisites: event.target.checked ? [...task.prerequisites, id] : task.prerequisites.filter((dependency) => dependency !== id),
          })} /> {text}
        </label>)}
      </fieldset>}
      {onUse && current === 'ready' && <button type="button" className="secondary" onClick={() => onUse(task)}>Use delivery task in handoff</button>}
      {onUse && task.review === false && <button type="button" className="secondary" onClick={() => update({ review: true })}>Confirm reviewed task</button>}
    </>}
    <details><summary>Verification evidence</summary>
      <h4>Tests shipped with the starter</h4>
      {evidence.length ? <><ul>{evidence.map((path) => <li key={path}><code>{path}</code></li>)}</ul>
        <p>Run <code>npm test</code> from the starter after setup.</p></> : <p>Test files are shown once verified starter context is available.</p>}
      <h4>Checks to run for this task</h4>
      {task?.checks.length ? <ul>{task.checks.map((check, index) => <li key={index}>{check}</li>)}</ul>
        : <p>Add at least one acceptance check before recording verification.</p>}
      <h4>Results you record</h4>
      {task && <fieldset disabled={disabled || !['ready','verified'].includes(current)}>
        <legend>Acceptance check results</legend>
        {task.checks.map((check, index) => <label key={index}>
          Outcome for check {index + 1}<span>{check}</span>
          <select value={task.outcomes[index]} onChange={(event) => update({
            outcomes: task.outcomes.map((outcome, other) => other === index ? event.target.value : outcome),
          })}>
            <option value="pending">Pending</option><option value="passed">Passed</option><option value="failed">Failed</option>
          </select>
        </label>)}
        <label>Reviewer notes <textarea rows={2} maxLength={600} value={task.notes} onChange={(event) => update({ notes: event.target.value })} /></label>
      </fieldset>}
    </details>
    {onUse && task && <details>
      <summary>Revise delivery task</summary>
      {editing !== task.id ? <button type="button" onClick={() => setEditing(task.id)}>Edit task definition</button> :
        <form key={task.id} onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const text = String(values.get('text')).trim();
          const checks = String(values.get('checks')).split('\n').map((check) => check.trim()).filter(Boolean);
          if (!text || checks.length > 8 || checks.some((check) => check.length > 300)) {
            setError('Enter a task and up to eight checks of at most 300 characters.');
            return;
          }
          update({ text, checks, area: String(values.get('area') ?? task.area) });
          setEditing(null);
        }}>
          <label>Task request <textarea name="text" maxLength={700} required defaultValue={task.text} /></label>
          {areaLabels.length > 0 && <label>Starter area <select name="area" defaultValue={task.area}>
            {areaLabels.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>}
          <label>Task acceptance checks <textarea name="checks" maxLength={2407} defaultValue={task.checks.join('\n')} /></label>
          <button type="submit" className="secondary">Save definition</button>
        </form>}
    </details>}
    <div className="action-row">
      <button className="secondary" type="button" disabled={!tasks.length || disabled} onClick={() => void download().catch((cause) => setError(cause.message))}>Download delivery plan</button>
      <label>Open delivery plan <input type="file" accept=".json,application/json" disabled={disabled} onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setError('');
        try {
          if (file.size > deliveryLimit) throw new Error('Choose a delivery plan smaller than 96 KiB.');
          onImport(readDelivery(await file.text(), configuration));
          setEditing(null);
        } catch (cause) { setError(cause.message); }
      }} /></label>
    </div>
  </section>;
}
