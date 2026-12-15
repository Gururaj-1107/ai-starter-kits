import React, { useState } from 'react';

export function FitEvidence({ matches }) {
  return matches.map(({ capability, matches: phrases, context }) => <div className="fit-evidence" key={capability}>
    <small>{context ? context.label : capability.replaceAll('-', ' ')}. Matched on {phrases.join(', ')}.</small>
    {context?.tests.length > 0 && <small>Exported verification {context.tests.map((path) =>
      <code key={path}>{path}</code>)}</small>}
  </div>);
}

export function BriefReview({ coverage, features, onTask, disabled }) {
  const [decisions, setDecisions] = useState({});
  const statuses = ['Needs clarification', 'Already included', 'Needs implementation'];
  const suggested = { unclear: statuses[0], included: statuses[1], next: statuses[2] };
  return <section className="brief-review" aria-labelledby="requirements-title">
    <h3 id="requirements-title">Starter fit report</h3>
    <p>Check each requirement against this starter’s working features. Only the tasks you add to the handoff go into the ZIP.</p>
    {!!features.length && <details><summary>Working features in this configuration</summary>
      <ul>{features.map((label) => <li key={label}>{label}</li>)}</ul>
    </details>}
    <ol>{coverage.map(({ requirement, featureMatches, status }, index) => {
      const decision = decisions[index] ?? suggested[status];
      return <li key={index}>
        <p>{requirement}</p>
        <FitEvidence matches={featureMatches} />
        {status === 'next' && <small>Suggested remaining work. Review the scope before adding it to your handoff.</small>}
        <div className="action-row">
          <label>Requirement {index + 1} <select value={decision}
            onChange={(event) => setDecisions({ ...decisions, [index]: event.target.value })}>
            {statuses.map((status) => <option key={status}>{status}</option>)}
          </select></label>
          {decision === statuses[2] && <button type="button" disabled={disabled || requirement.length > 700}
            aria-label={`Use requirement ${index + 1} as a task`} onClick={() => onTask({
              text: requirement, area: featureMatches.find(({ context }) => context)?.capability,
            })}>Use as a task</button>}
        </div>
        {decision === statuses[2] && requirement.length > 700 &&
          <small>Shorten this requirement to 700 characters or fewer.</small>}
      </li>;
    })}</ol>
  </section>;
}
