import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Finding = { id: number; title: string; location: string; severity: string; verification: string | null; duplicateOf: number | null };
function Board() {
  const { data, busy, error, act } = useDesk<Finding[]>('findings', []);
  return <Desk title="Accessibility Remediation Board" description="Record findings, group duplicates, and verify fixes."
    busy={busy} error={error} loadDemo={() => void act('demo', 'POST')}>
    <section><h2>New finding</h2><form onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (await act('findings', 'POST', Object.fromEntries(new FormData(form)))) form.reset();
    }}>
      <label>Finding <input name="title" maxLength={160} required /></label>
      <label>Location <input name="location" maxLength={180} required /></label>
      <label>Severity <select name="severity"><option>moderate</option><option>low</option><option>high</option></select></label>
      <button disabled={busy}>Add finding</button>
    </form></section>
    <section><h2>Findings</h2>{data.map((finding) => <article key={finding.id}>
      <h3>{finding.title}</h3><p>{finding.location} · {finding.severity}</p>
      {finding.duplicateOf !== null ? <p>Duplicate of {data.find(({ id }) => id === finding.duplicateOf)?.title}</p>
        : finding.verification ? <p>Verified · {finding.verification}</p> : <>
          <form onSubmit={(event) => { event.preventDefault(); void act(`findings/${finding.id}/verify`, 'POST', Object.fromEntries(new FormData(event.currentTarget))); }}>
            <label>Verification notes <textarea name="notes" required maxLength={1000} /></label>
            <button disabled={busy}>Verify and close</button>
          </form>
          {data.some(({ id, duplicateOf }) => id !== finding.id && duplicateOf === null) && <form onSubmit={(event) => {
            event.preventDefault();
            void act(`findings/${finding.id}/duplicate`, 'POST', { target: Number(new FormData(event.currentTarget).get('target')) });
          }}>
            <label>Canonical finding <select name="target" required><option value="">Choose a finding</option>
              {data.filter(({ id, duplicateOf }) => id !== finding.id && duplicateOf === null).map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</select></label>
            <button disabled={busy}>Link duplicate</button>
          </form>}
        </>}
    </article>)}</section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Accessibility audit" tone="#254883" layout="queue">
    <Board />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
