import React from 'react';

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
