import React, { useState } from 'react';
import { setupFields } from '../catalog/recommend-project.mjs';
import { workingFeatures } from '../catalog/handoff.mjs';
import { projectSetup } from './project-setup.mjs';

const sections = [['included', 'Included'], ['next', 'Needs implementation'], ['unclear', 'Unclear']];

function Comparison({ row, onSelect, onRemove, busy }) {
  const { configuration, template, requirementsCovered, traits } = row;
  const featureLabels = workingFeatures(row);
  const setup = projectSetup(row);
  return <article className="match-card">
    <h3>{template.name}</h3>
    <code>{configuration.id}</code>
    <dl>
      {setupFields.map(({ key, label, choices }) => <div key={key}><dt>{label}</dt>
        <dd>{choices.find(([value]) => value === traits[key])?.[1]}</dd></div>)}
      <div><dt>Tools</dt><dd>{setup.tools}</dd></div>
      {setup.environment.length > 0 && <div><dt>Environment</dt><dd>{setup.environment.join(', ')}</dd></div>}
      {setup.rolesSummary && <div><dt>Accounts</dt><dd>{setup.requiredAccounts && `${setup.requiredAccounts} for the walkthrough · `}{setup.rolesSummary}</dd></div>}
      <div><dt>Sample data</dt><dd>{setup.sample}</dd></div>
    </dl>
    <details><summary>Startup commands and prebuilt features</summary>
      <pre>{setup.startup.join('\n')}</pre>
      <ul>{featureLabels.map((label) => <li key={label}>{label}</li>)}</ul>
    </details>
    {sections.map(([status, heading]) => {
      const matches = requirementsCovered.filter((item) => item.status === status);
      if (!matches.length) return null;
      return <div className="match-evidence" key={status}>
        <h4>{heading}</h4><ul>{matches.map(({ requirement, featureMatches, extension }, index) => <li key={index}>
          {requirement}
          {status === 'included' && featureMatches.length > 0 && <small>Matches {featureMatches.flatMap(({ matches }) => matches).join(', ')}.</small>}
          {status === 'next' && <small>The starter does not declare {extension} support.</small>}
        </li>)}</ul>
      </div>;
    })}
    <div className="action-row">
      <button type="button" className="primary" aria-label={`Use configuration ${configuration.id}`}
        disabled={busy} onClick={() => onSelect(configuration.id)}>Use configuration</button>
      <button type="button" className="text-button" aria-label={`Remove configuration ${configuration.id}`}
        onClick={() => onRemove(configuration.id)}>Remove</button>
    </div>
  </article>;
}

export function ProjectMatches({ requirements, onRequirements, setup, onSetup, result, onSelect, busy, active }) {
  const [manual, setManual] = useState(null);
  const [candidate, setCandidate] = useState('');
  const eligibleIds = new Set(result.eligible.map(({ configuration }) => configuration.id));
  const picked = (manual ?? result.suggestions.map(({ configuration }) => configuration.id)).filter((id) => eligibleIds.has(id));
  const compare = picked.map((id) => result.eligible.find(({ configuration }) => configuration.id === id));
  return <section className="project-matches" aria-labelledby="compare-heading">
    <h2 id="compare-heading" tabIndex={-1}>Compare configurations</h2>
    {active && <details className="match-requirements">
      <summary>Edit requirements used for matching</summary>
      {requirements.map((text, index) => <label key={index}>Match requirement {index + 1}
        <input value={text} maxLength={1500} onChange={(event) => {
          const value = event.target.value;
          onRequirements(requirements.map((item, other) => index === other ? value : item));
          setManual(null);
        }} />
      </label>)}
      <button type="button" className="secondary" onClick={() => onRequirements([...requirements, ''])}>Add match requirement</button>
    </details>}
    <div className="match-controls">
      {setupFields.map(({ key, label, choices }) => <label key={key}>Match {label.toLowerCase()}
        <select value={setup[key] ?? ''} onChange={(event) => {
          onSetup({ ...setup, [key]: event.target.value });
          setManual(null);
        }}>
          <option value="">Any</option>
          {setup[key] === 'conflict' && <option value="conflict">Conflicting requirements</option>}
          {choices.flatMap(([value, description]) => [
            <option key={`require:${value}`} value={`require:${value}`}>Require {description}</option>,
            <option key={`prefer:${value}`} value={`prefer:${value}`}>Prefer {description}</option>,
          ])}
        </select>
      </label>)}
    </div>
    {result.blockers.length > 0 && <p role="status">No tested configuration meets these requirements together. {result.blockers.join(' · ')}. Choose which requirement to relax.</p>}
    {active && result.eligible.length > 0 && !result.suggestions.length && <p role="status">The brief has no clear capability match. You can still compare configurations or browse the catalog.</p>}
    {result.eligible.length > 0 && <form className="action-row" onSubmit={(event) => {
      event.preventDefault();
      if (!eligibleIds.has(candidate) || picked.length === 3 || picked.includes(candidate)) return;
      setManual([...picked, candidate]);
      setCandidate('');
    }}>
      <label>Add to comparison <select value={eligibleIds.has(candidate) && !picked.includes(candidate) ? candidate : ''}
        onChange={(event) => setCandidate(event.target.value)} disabled={picked.length === 3}>
        <option value="">Choose a tested configuration</option>
        {result.eligible.filter(({ configuration }) => !picked.includes(configuration.id)).map(({ configuration, template }) =>
          <option key={configuration.id} value={configuration.id}>{template.name} · {configuration.id}</option>)}
      </select></label>
      <button className="secondary" type="submit" disabled={!eligibleIds.has(candidate) || picked.length === 3 || picked.includes(candidate)}>Add configuration</button>
      {manual && <button type="button" className="text-button" onClick={() => setManual(null)}>Reset comparison</button>}
    </form>}
    {compare.length > 0 && <div className="match-grid">
      {compare.map((row) => <Comparison key={row.configuration.id} row={row} busy={busy}
        onSelect={onSelect} onRemove={(id) => setManual(picked.filter((item) => item !== id))} />)}
    </div>}
  </section>;
}
