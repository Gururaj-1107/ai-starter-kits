import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';
import './style.css';

type PurchaseRequest = {
  id: string;
  title: string;
  description: string;
  currency: string;
  selectedQuoteId: string | null;
  rationale: string | null;
  selectedAt: string | null;
};
type Quote = { id: string; supplier: string; amountCents: number; leadDays: number; notes: string };
type Comparison = PurchaseRequest & { quotes: Quote[] };

const endpoint = 'purchase-requests';
function formData(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return { form: event.currentTarget, values: new FormData(event.currentTarget) };
}

function Workspace({ user }: { user: User }) {
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [comparison, setComparison] = useState<Comparison>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const requester = user.role === 'requester';

  useEffect(() => {
    let active = true;
    setBusy(true);
    void call<PurchaseRequest[]>(endpoint).then((items) => {
      if (active) setRequests(items);
    }).catch((failure: Error) => {
      if (active) setError(failure.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setStatus('');
    try { await action(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  function open(id: string) {
    return run(async () => setComparison(await call<Comparison>(`${endpoint}/${id}`)));
  }

  function create(event: FormEvent<HTMLFormElement>) {
    const { form, values } = formData(event);
    void run(async () => {
      const saved = await call<PurchaseRequest>(endpoint, 'POST', Object.fromEntries(values));
      setRequests((items) => [saved, ...items]);
      setComparison({ ...saved, quotes: [] });
      setStatus('Purchase request created.');
      form.reset();
    });
  }

  function addQuote(event: FormEvent<HTMLFormElement>, current: Comparison) {
    const { form, values } = formData(event);
    const [units, fraction = ''] = String(values.get('amount')).split('.');
    const amountCents = Number(units) * 100 + Number(fraction.padEnd(2, '0'));
    void run(async () => {
      const quote = await call<Quote>(`${endpoint}/${current.id}/quotes`, 'POST', {
        supplier: values.get('supplier'), amountCents, leadDays: Number(values.get('leadDays')), notes: values.get('notes'),
      });
      const quotes = [...current.quotes, quote].sort((a, b) => a.amountCents - b.amountCents || a.supplier.localeCompare(b.supplier));
      setComparison({ ...current, quotes });
      setStatus('Quote recorded.');
      form.reset();
    });
  }

  function selectQuote(event: FormEvent<HTMLFormElement>, current: Comparison) {
    const { values } = formData(event);
    void run(async () => {
      const saved = await call<PurchaseRequest>(`${endpoint}/${current.id}/selection`, 'POST', Object.fromEntries(values));
      setComparison({ ...saved, quotes: current.quotes });
      setRequests((items) => items.map((item) => item.id === saved.id ? saved : item));
      setStatus('Supplier selection recorded.');
    });
  }

  return <>
    <p className="quote-intro">Compare supplier prices and delivery times, then record the reason for your selection.</p>
    {error && <p role="alert">{error}</p>}
    <p role="status" className="quote-feedback">{busy ? 'Loading…' : status}</p>
    <div className="quote-layout">
      <aside aria-label="Purchase request queue">
        <section><div className="quote-heading"><h2>Purchase requests</h2>
          <button type="button" disabled={busy} onClick={() => void run(async () => {
            setRequests(await call<PurchaseRequest[]>(endpoint));
            if (comparison) setComparison(await call<Comparison>(`${endpoint}/${comparison.id}`));
          })}>Refresh</button></div>
          {!busy && requests.length === 0 && <p>No purchase requests yet.</p>}
          <ul className="quote-queue">{requests.map((item) => <li key={item.id}>
            <button type="button" disabled={busy} aria-pressed={item.id === comparison?.id} onClick={() => void open(item.id)}>
              <strong>{item.title}</strong><span>{item.selectedQuoteId ? 'Selected' : 'Collecting quotes'}</span>
            </button>
          </li>)}</ul>
        </section>
        {requester && <form onSubmit={create}><fieldset disabled={busy}>
          <legend>New purchase request</legend>
          <label>Request title <input name="title" required maxLength={120} /></label>
          <label>What are you buying? <textarea name="description" required maxLength={1000} rows={3} /></label>
          <label>Currency <select name="currency"><option>USD</option><option>EUR</option><option>GBP</option></select></label>
          <button>Create request</button>
        </fieldset></form>}
      </aside>
      <div>
        {comparison ? <section key={comparison.id} aria-labelledby="comparison-title">
          <h2 id="comparison-title">{comparison.title}</h2>
          <p className="quote-description">{comparison.description}</p>
          <h3>Supplier quotes</h3>
          {comparison.quotes.length === 0 ? <p>No quotes recorded yet.</p> : <div className="overflow" tabIndex={0} role="region" aria-label="Supplier quote comparison">
            <table><thead><tr><th scope="col">Supplier</th><th scope="col">Total ({comparison.currency})</th><th scope="col">Lead time</th><th scope="col">Notes</th></tr></thead>
              <tbody>{comparison.quotes.map((quote) => <tr key={quote.id} className={quote.id === comparison.selectedQuoteId ? 'selected-quote' : undefined}>
                <th scope="row">{quote.supplier}{quote.id === comparison.selectedQuoteId && <small>Selected</small>}</th>
                <td>{new Intl.NumberFormat(undefined, { style: 'currency', currency: comparison.currency }).format(quote.amountCents / 100)}</td>
                <td>{quote.leadDays} days</td><td>{quote.notes || '—'}</td>
              </tr>)}</tbody>
            </table></div>}
          {comparison.selectedAt && <div className="quote-decision"><h3>Selection rationale</h3>
            <p className="quote-description">{comparison.rationale}</p>
            <time dateTime={comparison.selectedAt}>{new Date(comparison.selectedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</time>
          </div>}
          {requester && !comparison.selectedQuoteId && <>
            <form onSubmit={(event) => addQuote(event, comparison)}><fieldset disabled={busy}>
              <legend>Record a quote</legend>
              <label>Supplier <input name="supplier" required maxLength={120} /></label>
              <div className="quote-fields">
                <label>Total in {comparison.currency} <input name="amount" inputMode="decimal" required pattern={'[0-9]{1,7}(\\.[0-9]{1,2})?'} placeholder="0.00" /></label>
                <label>Lead time in days <input name="leadDays" type="number" min={0} max={3650} required /></label>
              </div>
              <label>Quote notes <textarea name="notes" maxLength={1000} rows={2} /></label>
              <button>Record quote</button>
            </fieldset></form>
            {comparison.quotes.length > 0 && <form onSubmit={(event) => selectQuote(event, comparison)}><fieldset disabled={busy}>
              <legend>Document the selection</legend>
              <label>Selected supplier <select name="quoteId" defaultValue="" required><option value="" disabled>Choose a quote</option>
                {comparison.quotes.map((quote) => <option key={quote.id} value={quote.id}>{quote.supplier} · {(quote.amountCents / 100).toFixed(2)} {comparison.currency} · {quote.leadDays} days</option>)}
              </select></label>
              <label>Selection rationale <textarea name="rationale" required maxLength={1000} rows={3} /></label>
              <p>The decision and its quotes are final once recorded.</p>
              <button>Record selection</button>
            </fieldset></form>}
          </>}
        </section> : <section className="quote-empty"><h2>Compare quotes</h2><p>Open a purchase request to see its quotes and selection.</p></section>}
      </div>
    </div>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Procurement" tone="#245384" layout="ledger">
    <OpsShell title="Supplier Quote Comparison">
  {(user) => <Workspace key={`${user.id}:${user.role}`} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
