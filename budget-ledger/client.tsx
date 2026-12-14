import { Workbench } from '../ops/workbench';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Entry = { id: number; label: string; category: string; kind: string; cents: number; postedOn: string };
type Ledger = { rows: Entry[]; totals: Pick<Entry, 'category' | 'kind' | 'cents'>[]; income: number; expenses: number; net: number };
const date = () => new Date().toISOString().slice(0, 10);
const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
function Budget() {
  const [month, setMonth] = useState(date().slice(0, 7));
  const { data, error, busy, act } = useDesk<Ledger>(`ledger?month=${month}`, { rows: [], totals: [], income: 0, expenses: 0, net: 0 });
  return <Desk title="Personal Budget Ledger" description="Record USD transactions and review exact monthly balances."
    error={error} busy={busy} loadDemo={() => void act('demo', 'POST')}>
    <section><h2>New transaction</h2>
      <form onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const { amount, ...fields } = Object.fromEntries(new FormData(form));
        const [dollars, fraction = ''] = String(amount).split('.');
        const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
        if (await act('entries', 'POST', { ...fields, cents })) form.reset();
      }}>
        <label>Description <input name="label" maxLength={120} required /></label>
        <label>Category <input name="category" maxLength={50} required /></label>
        <label>Type <select name="kind"><option value="expense">Expense</option><option value="income">Income</option></select></label>
        <label>Amount in USD <input name="amount" inputMode="decimal" pattern="[0-9]{1,7}(\.[0-9]{1,2})?" required /></label>
        <label>Transaction date <input name="postedOn" type="date" defaultValue={date()} required /></label>
        <button disabled={busy}>Record transaction</button>
      </form>
    </section>
    <section><h2>Monthly reconciliation</h2>
      <label>Month <input type="month" value={month} disabled={busy} onChange={(event) => {
        if (event.target.value) setMonth(event.target.value);
      }} /></label>
      <p role="status">Income {money(data.income)} · Expenses {money(data.expenses)} · Balance {money(data.net)}</p>
      <ul>{data.totals.map((item) => <li key={JSON.stringify([item.kind, item.category])}>{item.category} ({item.kind}) · {money(item.cents)}</li>)}</ul>
      {data.rows.map((item) => <article key={item.id}><h3>{item.label}</h3><p>{item.postedOn} · {money(item.cents)}</p>
        <button disabled={busy} onClick={() => { if (window.confirm('Remove this transaction?')) void act(`entries/${item.id}`, 'DELETE'); }}>Remove</button>
      </article>)}
    </section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Monthly budget" tone="#166348" layout="ledger">
    <Budget />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
