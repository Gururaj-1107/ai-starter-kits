import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Checklist = { id: number; title: string; items: string[]; version: number };
type Report = { id: number; site: string; checklist: string; items: string[]; version: number; completed: string[]; finalizedAt: string | null };
const fields = (values: FormData) => ({ title: String(values.get('title')),
  items: String(values.get('items')).split('\n').map((line) => line.trim()).filter(Boolean) });
function Inspections() {
  const { data, error, busy, act } = useDesk<{ checklists: Checklist[]; reports: Report[] }>('workspace', { checklists: [], reports: [] });
  return <Desk title="Field Inspection Log" description="Draft and finalize inspections against a saved copy of a checklist."
    busy={busy} error={error} loadDemo={() => void act('demo', 'POST')}>
    <section><h2>Checklists</h2><form onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (await act('checklists', 'POST', fields(new FormData(form)))) form.reset();
    }}><label>Checklist title <input name="title" required maxLength={120} /></label>
      <label>Items, one per line <textarea name="items" required maxLength={2000} /></label><button disabled={busy}>Create checklist</button></form>
      {data.checklists.map(({ id, title, items, version }) => <details key={id}><summary>{title} · v{version}</summary>
        <form key={version} onSubmit={(event) => {
          event.preventDefault();
          void act(`checklists/${id}`, 'PUT', { ...fields(new FormData(event.currentTarget)), version });
        }}><label>Checklist title <input name="title" defaultValue={title} required maxLength={120} /></label>
          <label>Items, one per line <textarea name="items" defaultValue={items.join('\n')} required maxLength={2000} /></label>
          <button disabled={busy}>Save checklist revision</button></form>
      </details>)}
    </section>
    <section><h2>Inspections</h2><form onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      if (await act('reports', 'POST', { site: data.get('site'), checklistId: Number(data.get('checklist')) })) form.reset();
    }}><label>Site <input name="site" required maxLength={120} /></label>
      <label>Checklist <select name="checklist" required><option value="">Choose a checklist</option>
        {data.checklists.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</select></label>
      <button disabled={busy || !data.checklists.length}>Start inspection</button></form>
      {data.reports.map((report) => <article key={report.id}><h3>{report.site}</h3><p>{report.checklist} · v{report.version}</p>
        {report.finalizedAt ? <><p>Finalized</p><ul>{report.items.map((line) => <li key={line}>{line}</li>)}</ul></>
          : <form onSubmit={(event) => {
            event.preventDefault();
            void act(`reports/${report.id}`, 'PUT', { completed: new FormData(event.currentTarget).getAll('item'),
              finalize: (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'finalize' });
          }}>{report.items.map((item) => <label key={item}><input name="item" type="checkbox" value={item} defaultChecked={report.completed.includes(item)} /> {item}</label>)}
            <button disabled={busy}>Save draft</button><button value="finalize" disabled={busy}>Finalize inspection</button></form>}
      </article>)}
    </section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Site checks" tone="#395c48" layout="board">
    <Inspections />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
