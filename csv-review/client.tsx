import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call } from '../local-workspace/client';

type Row = { index: number; cells: string[]; missing: boolean; duplicate: boolean };
type Dataset = { headers: string[]; rows: Row[]; revision: number };
const sample = 'Name,Team\r\nAvery,Design\r\nAvery,Design\r\nRobin,\r\n';

function App() {
  const [data, setData] = useState<Dataset>({ headers: [], rows: [], revision: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Row>();
  useEffect(() => { void call<Dataset>('dataset').then(setData).catch((cause: Error) => setError(cause.message)); }, []);

  async function act(operation: () => Promise<Dataset>, resetPage = false) {
    setBusy(true);
    setError('');
    try {
      setData(await operation());
      setEditing(undefined);
      if (resetPage) setPage(0);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('csv');
    if (!(file instanceof File) || !file.size || file.size > 262144) {
      setError('Choose a UTF-8 CSV of 256 KiB or less.');
      return;
    }
    void act(async () => {
      const csv = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const next = await call<Dataset>('dataset', 'PUT', { csv });
      form.reset();
      return next;
    }, true);
  }
  const issues = data.rows.filter((row) => row.missing || row.duplicate);
  const visible = issuesOnly ? issues : data.rows;
  const currentPage = Math.max(0, Math.min(page, Math.ceil(visible.length / 20) - 1));
  return <main>
    <h1>CSV Data Review Workbench</h1>
    <p>Replace the current dataset with a CSV or sample. Review missing cells and duplicate rows before exporting.</p>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={upload}>
      <label>CSV file <input name="csv" type="file" accept=".csv,text/csv" required /></label>
      <button disabled={busy}>Import and replace dataset</button>
      <button type="button" disabled={busy} onClick={() => void act(() => call('dataset', 'PUT', { csv: sample }), true)}>Load sample and replace dataset</button>
    </form>
    {data.headers.length > 0 && <section>
      <h2>Review rows</h2>
      <button type="button" disabled={busy} onClick={() => void act(() => call('dataset'), true)}>Refresh dataset</button>
      <p role="status">{data.rows.length} rows · {issues.length} need review</p>
      <label><input type="checkbox" checked={issuesOnly} onChange={(event) => { setIssuesOnly(event.target.checked); setPage(0); }} /> Show flagged rows only</label>
      {editing && <form key={editing.index} onSubmit={(event) => {
        event.preventDefault();
        const cells = new FormData(event.currentTarget).getAll('cell');
        void act(() => call(`rows/${editing.index}`, 'PATCH', { cells, revision: data.revision }));
      }}>
        <h3>Edit row {editing.index + 1}</h3>
        {data.headers.map((header, index) => <label key={header}>{header} <textarea name="cell" defaultValue={editing.cells[index]} maxLength={500} rows={2} /></label>)}
        <button disabled={busy}>Save row</button>
        <button disabled={busy} type="button" onClick={() => setEditing(undefined)}>Cancel edit</button>
      </form>}
      <div style={{ overflowX: 'auto' }}><table>
        <thead><tr><th scope="col">Row</th>{data.headers.map((header) => <th scope="col" key={header}>{header}</th>)}<th scope="col">Review</th></tr></thead>
        <tbody>{visible.slice(currentPage * 20, (currentPage + 1) * 20).map((row) => <tr key={row.index}>
          <th scope="row">{row.index + 1}</th>{row.cells.map((cell, index) => <td key={data.headers[index]}>{cell || '—'}</td>)}
          <td>{[row.missing && 'Missing values', row.duplicate && 'Duplicate'].filter(Boolean).join(', ')}
            <button type="button" disabled={busy} onClick={() => setEditing(row)} aria-label={`Edit row ${row.index + 1}`}>Edit</button>
            <button type="button" disabled={busy} aria-label={`Remove row ${row.index + 1}`}
              onClick={() => void act(() => call(`rows/${row.index}`, 'PATCH', { cells: null, revision: data.revision }))}>Remove</button>
          </td>
        </tr>)}</tbody>
      </table></div>
      {visible.length > 20 && <nav aria-label="Dataset pages">
        <button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span> Page {currentPage + 1} of {Math.ceil(visible.length / 20)} </span>
        <button disabled={(currentPage + 1) * 20 >= visible.length} onClick={() => setPage(currentPage + 1)}>Next</button>
      </nav>}
      {issues.length === 0 && <p><a href="/api/export" download>Download cleaned CSV</a></p>}
    </section>}
  </main>;
}

export default function AppScreen() {
  return <Workbench name="Data cleanup" tone="#236053" layout="ledger">
    <App />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
