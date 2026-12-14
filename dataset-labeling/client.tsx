import { Workbench } from '../ops/workbench';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Row = { id: string; content: string; state: 'pending' | 'deferred' | 'labeled'; label: string | null };
function Labeling() {
  const [filter, setFilter] = useState<Row['state']>('pending');
  const { data, error, busy, act } = useDesk<Row[]>('queue', []);
  return <Desk title="Dataset Labeling Queue" description="Import rows with stable IDs, label them, and pick up where you left off."
    busy={busy} error={error} loadDemo={() => void act('demo', 'POST')}>
    <section><h2>Import dataset</h2><form onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (await act('import', 'POST', { csv: new FormData(form).get('csv') })) form.reset();
    }}><label>CSV with id,text headers <textarea name="csv" rows={4} required maxLength={192000} /></label>
      <button disabled={busy}>Import rows</button></form></section>
    <section><h2>Labeling queue</h2>
      <label>Queue status <select value={filter} onChange={(event) => setFilter(event.target.value as Row['state'])}>
        <option value="pending">Pending</option><option value="deferred">Deferred</option><option value="labeled">Labeled</option></select></label>
      <p role="status">{data.filter(({ state }) => state === 'pending').length} pending · {data.filter(({ state }) => state === 'labeled').length} labeled</p>
      {data.filter(({ state }) => state === filter).map((row) => <article key={row.id}><h3>{row.id}</h3><p>{row.content}</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          void act(`queue/${row.id}`, 'PATCH', { state: 'labeled', label: new FormData(event.currentTarget).get('label') });
        }}><label>Label <input name="label" maxLength={80} required defaultValue={row.label ?? ''} /></label>
          <button disabled={busy}>Save label</button>
          {row.state !== 'labeled' && <button type="button" disabled={busy} onClick={() => void act(`queue/${row.id}`, 'PATCH',
            { state: row.state === 'pending' ? 'deferred' : 'pending' })}>{row.state === 'pending' ? 'Defer row' : 'Return to queue'}</button>}
        </form>
      </article>)}
      <a href="/api/export" download="dataset-labels.csv">Export labels as CSV</a>
    </section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Annotation queue" tone="#1a6273" layout="queue">
    <Labeling />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
