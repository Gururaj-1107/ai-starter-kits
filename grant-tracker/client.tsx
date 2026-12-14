import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Grant = { id: number; title: string; dueOn: string; status: string; documentReady: number; overdue: number; history: { status: string; at: string }[] };
function Tracker() {
  const { data: grants, error, busy, act } = useDesk<Grant[]>('grants', []);
  return <Desk title="Grant Application Tracker" description="Track application deadlines, document readiness, and decisions."
    error={error} busy={busy} loadDemo={() => void act('demo', 'POST')}>
    <section><h2>New grant application</h2>
      <form onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget;
        if (await act('grants', 'POST', Object.fromEntries(new FormData(form)))) form.reset(); }}>
        <label>Grant title <input name="title" maxLength={160} required /></label>
        <label>Deadline <input name="dueOn" type="date" required /></label>
        <button disabled={busy}>Add application</button>
      </form>
    </section>
    <section><h2>Applications</h2>
      <p role="status">{grants.filter((grant) => grant.overdue).length} overdue</p>
      {grants.map((grant) => <article key={grant.id}><h3>{grant.title}</h3>
        <p>{grant.dueOn} · {grant.status}{grant.overdue ? ' · Overdue' : ''}</p>
        <form key={`${grant.status}-${grant.documentReady}`} onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void act(`grants/${grant.id}`, 'PATCH', { status: form.get('status'), documentReady: form.has('ready') });
        }}>
          <label><input name="ready" type="checkbox" defaultChecked={Boolean(grant.documentReady)} /> Documents ready</label>
          <label>Application status <select name="status" defaultValue={grant.status}>
            {[grant.status, ...(grant.status === 'draft' ? ['submitted'] : grant.status === 'submitted' ? ['awarded', 'declined'] : [])]
              .map((status) => <option key={status}>{status}</option>)}
          </select></label>
          <button disabled={busy}>Update application</button>
        </form>
        <details><summary>Status history</summary><ol>{grant.history.map((entry, index) =>
          <li key={index}>{entry.status} · {entry.at} UTC</li>)}</ol></details>
      </article>)}
    </section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Funding calendar" tone="#315a6b" layout="board">
    <Tracker />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
