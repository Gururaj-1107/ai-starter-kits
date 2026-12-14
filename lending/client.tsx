import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Item = { id: string; tag: string; name: string; available: boolean };
type Loan = { id: string; tag: string; name: string; dueAt: string; returnedAt: string | null; overdue: boolean };
type LendingData = { equipment: Item[]; loans: Loan[] };

function LendingBoard({ user }: { user: User }) {
  const [data, setData] = useState<LendingData>({ equipment: [], loans: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const custodian = user.role === 'custodian';

  async function refresh() { setData(await call<LendingData>('lending')); }
  useEffect(() => { void refresh().catch((error: Error) => setError(error.message)); }, []);
  async function act(operation: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try { await operation(); await refresh(); setMessage(success); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>, item?: Item) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void act(async () => {
      if (item) await call(`equipment/${item.id}/checkout`, 'POST', {
        borrowerEmail: values.borrowerEmail, dueAt: new Date(String(values.dueAt)).toISOString(),
      });
      else await call('equipment', 'POST', values);
      form.reset();
    }, item ? 'Equipment checked out.' : 'Equipment added.');
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {custodian && <section aria-labelledby="add-heading"><h2 id="add-heading">Add equipment</h2><form onSubmit={(event) => submit(event)}>
      <label>Asset tag <input name="tag" required maxLength={30} pattern="[A-Za-z0-9\u002D]+" /></label>
      <label>Equipment name <input name="name" required maxLength={100} /></label>
      <button disabled={busy}>Add equipment</button>
    </form></section>}
    <section aria-labelledby="equipment-heading"><h2 id="equipment-heading">Equipment</h2>
      <button disabled={busy} onClick={() => void act(refresh, 'Equipment refreshed.')}>Refresh equipment</button>
      {data.equipment.length === 0 && <p>No equipment has been added.</p>}
      {data.equipment.map((item) => <article key={item.id}><h3>{item.name}</h3><p>{item.tag} · {item.available ? 'Available' : 'Checked out'}</p>
        {custodian && item.available && <form onSubmit={(event) => submit(event, item)}>
          <label>Borrower email <input name="borrowerEmail" type="email" required maxLength={254} /></label>
          <label>Local due time <input name="dueAt" type="datetime-local" required /></label>
          <button disabled={busy}>Check out {item.tag}</button>
        </form>}</article>)}
    </section>
    <section aria-labelledby="loans-heading"><h2 id="loans-heading">{custodian ? 'Loan history' : 'My loans'}</h2>
      {data.loans.length === 0 && <p>No loans to show.</p>}
      {data.loans.map((loan) => <article key={loan.id}><h3>{loan.name} · {loan.tag}</h3><p>
        {loan.returnedAt ? 'Returned' : loan.overdue ? 'Overdue' : 'Checked out'} · due{' '}
        <time dateTime={loan.dueAt}>{new Date(loan.dueAt).toLocaleString()}</time></p>
        {custodian && !loan.returnedAt && <button disabled={busy} onClick={() => void act(
          () => call(`loans/${loan.id}/return`, 'POST'), 'Return recorded.')}>Record return</button>}</article>)}
    </section>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Equipment desk" tone="#28645b" layout="queue">
    <OpsShell title="Equipment Lending">
  {(user) => <LendingBoard key={user.id} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
