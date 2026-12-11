import React, { useState } from 'react';
import { recommend } from '../catalog/engine.mjs';

export function BriefReview({ brief, template, features, onTask, disabled }) {
  const [decisions, setDecisions] = useState({});
  const requirements = [...new Set(brief.split(/\r?\n|[.!?](?=\s|$)|;\s+/u)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/u, '').trim()).filter(Boolean))];
  const statuses = ['Needs clarification', 'Already included', 'Needs implementation'];
  return <section className="brief-review" aria-labelledby="requirements-title">
    <h3 id="requirements-title">Review brief requirements</h3>
    <p>Check each requirement against this starter’s working features. Only the tasks you add to the handoff go into the ZIP.</p>
    {!!features.length && <details><summary>Working features in this configuration</summary>
      <ul>{features.map((label) => <li key={label}>{label}</li>)}</ul>
    </details>}
    <ol>{requirements.map((requirement, index) => {
      const { matches } = recommend([template], requirement)[0];
      return <li key={requirement}>
        <p>{requirement}</p>
        {matches.length > 0 && <small>Possible match on {matches.join(', ')}. Confirm against the working features.</small>}
        <div className="action-row">
          <label>Requirement {index + 1} <select value={decisions[index] ?? statuses[0]}
            onChange={(event) => setDecisions({ ...decisions, [index]: event.target.value })}>
            {statuses.map((status) => <option key={status}>{status}</option>)}
          </select></label>
          {decisions[index] === statuses[2] && <button type="button" disabled={disabled || requirement.length > 700}
            aria-label={`Use requirement ${index + 1} as a task`} onClick={() => onTask(requirement)}>Use as a task</button>}
        </div>
        {decisions[index] === statuses[2] && requirement.length > 700 &&
          <small>Enter a shorter, single task in the handoff editor.</small>}
      </li>;
    })}</ol>
  </section>;
}
