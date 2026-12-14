import { Workbench } from '../ops/workbench';
import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Catalog = { products: { sku: string; name: string }[]; locations: { code: string; name: string }[];
  stock: { sku: string; location: string; quantity: number }[];
  lowStock: { sku: string; location: string; quantity: number; threshold: number }[];
  history: { id: string; sku: string; from_location: string | null; to_location: string | null; quantity: number; created_at: string }[] };

function Inventory({ manager }: { manager: boolean }) {
  const [data, setData] = useState<Catalog>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const retry = useRef<{ payload: string; key: string } | null>(null);
  const refresh = async () => setData(await call<Catalog>('inventory'));
  useEffect(() => { void refresh().catch((failure: Error) => setError(failure.message)); }, []);
  function run(task: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('');
    void task().catch((failure: Error) => setError(failure.message)).finally(() => setBusy(false));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const payload = { sku: values.get('sku'), from: values.get('from') || null, to: values.get('to') || null, quantity: Number(values.get('quantity')) };
    const signature = JSON.stringify(payload);
    if (retry.current?.payload !== signature) retry.current = { payload: signature, key: crypto.randomUUID() };
    const key = retry.current.key;
    run(async () => { await call('movements', 'POST', { ...payload, key }); retry.current = null; form.reset(); setMessage('Movement recorded.'); await refresh(); });
  }
  return <>{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <div className="ops-grid"><section><h2>Record movement</h2>
      <p>Leave the source empty for a receipt or the destination empty for a withdrawal.</p>
      <form onSubmit={submit}>
        <label>Product <select name="sku" required><option value="">Choose product</option>{data?.products.map((p) => <option key={p.sku} value={p.sku}>{p.name}</option>)}</select></label>
        {['from', 'to'].map((name) => <label key={name}>{name === 'from' ? 'Source' : 'Destination'} <select name={name}>
          <option value="">None</option>{data?.locations.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select></label>)}
        <label>Quantity <input name="quantity" type="number" min={1} max={1000000} required /></label>
        <button disabled={busy}>Record movement</button>
      </form>
      </section>{manager && <section><h2>Manage catalog</h2>
        {['products', 'locations'].map((kind) => <form key={kind} onSubmit={(event) => {
          event.preventDefault(); const form = event.currentTarget; const body = Object.fromEntries(new FormData(form));
          run(async () => { await call(kind, 'POST', body); form.reset(); await refresh(); });
        }}><h3>{kind === 'products' ? 'New product' : 'New location'}</h3>
          <label>Code <input name="code" maxLength={24} pattern="[A-Z0-9\-]+" required /></label>
          <label>Name <input name="name" maxLength={80} required /></label>
          <button disabled={busy}>Add {kind === 'products' ? 'product' : 'location'}</button>
        </form>)}
        <form onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const threshold = fields.get('threshold');
          run(async () => {
            await call(`products/${fields.get('sku')}/reorder`, 'PATCH', { threshold: threshold === '' ? null : Number(threshold) });
            setMessage('Reorder threshold updated.');
            await refresh();
          });
        }}><h3>Reorder threshold</h3>
          <label>Threshold product <select name="sku" required><option value="">Choose product</option>
            {data?.products.map(({ sku, name }) => <option key={sku} value={sku}>{name}</option>)}</select></label>
          <label>Threshold quantity (blank to clear) <input name="threshold" type="number" min={0} max={1000000} /></label>
          <button disabled={busy}>Save threshold</button>
        </form>
      </section>}</div>
    <section><h2>Below reorder threshold</h2>
      {data?.lowStock.length ? <ul>{data.lowStock.map((row) => <li key={`${row.sku}-${row.location}`}>
        {row.sku} at {row.location}: {row.quantity} available, reorder at {row.threshold}
      </li>)}</ul> : <p>No locations are below a configured threshold.</p>}
    </section>
    <section className="overflow"><h2>Stock balances</h2><table tabIndex={0} aria-label="Stock balances"><thead><tr><th>SKU</th><th>Location</th><th>Quantity</th></tr></thead>
      <tbody>{data?.stock.map((row) => <tr key={`${row.sku}-${row.location}`}><td>{row.sku}</td><td>{row.location}</td><td>{row.quantity}</td></tr>)}</tbody></table></section>
    <section className="overflow"><h2>Movement history</h2><table tabIndex={0} aria-label="Movement history"><thead><tr><th>SKU</th><th>Source</th><th>Destination</th><th>Quantity</th><th>Time</th></tr></thead>
      <tbody>{data?.history.map((row) => <tr key={row.id}><td>{row.sku}</td><td>{row.from_location ?? '—'}</td><td>{row.to_location ?? '—'}</td><td>{row.quantity}</td><td>{new Date(row.created_at).toLocaleString()}</td></tr>)}</tbody></table></section>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Stock control" tone="#115466" layout="ledger">
    <OpsShell title="Inventory Operations">{(user: User) => <Inventory manager={user.role === 'manager'} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
