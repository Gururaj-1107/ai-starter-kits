import React from 'react';

export function SetupChecklist({ setup, completed, onToggle, onTask, taskDisabled }) {
  const { workflow, steps, sample, seedCommand } = setup;
  return <>
    {workflow && <div className="first-workflow">
      <h4>{workflow.name}</h4>
      <p>{sample}</p>
      {seedCommand && <details><summary>Seed sample data (optional)</summary><pre>{seedCommand}</pre></details>}
      <button type="button" className="secondary" disabled={taskDisabled}
        onClick={() => onTask(workflow.task)}>Use suggested first task</button>
    </div>}
    <p>Your checkmarks record progress and are included in PROJECT_PLAN.md. Run the verification command separately.</p>
    <ol className="setup-checks">
      {steps.map(({ id, label, commands }) => <li key={id}>
        <label><input type="checkbox" checked={completed.has(id)} onChange={() => onToggle(id)} /><span>{label}</span></label>
        {commands?.length > 0 && <pre>{commands.join('\n')}</pre>}
      </li>)}
    </ol>
  </>;
}

export function RecoveredChecklist({ checklist, selection, onSelection, onUse }) {
  if (!checklist) return null;
  const showItems = (items, title) => items.length > 0 && <>
    <h5>{title}</h5>
    <ul>{items.map(({ text, completed }, index) => <li key={index}>
      <strong>{completed ? 'Completed' : 'Pending'}:</strong> {text}
    </li>)}</ul>
  </>;
  return <details><summary>Recovered build checklist</summary>
    {showItems(checklist.setup, 'Setup progress')}
    {showItems(checklist.tasks, 'Implementation tasks')}
    {checklist.pending.length > 1 && <label>Next unchecked task <select value={selection} onChange={(event) => onSelection(event.target.value)}>
      {checklist.pending.map((task) => <option key={task}>{task}</option>)}
    </select></label>}
    {selection && <button type="button" className="secondary" onClick={onUse}>Use next unchecked task</button>}
    <details><summary>Original checklist text</summary><pre aria-label="Recovered build checklist">{checklist.text}</pre></details>
  </details>;
}
