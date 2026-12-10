import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Grocery } from '../grocery/workspace';
import { OperationsRequest } from '../ops/pro-ui';
import { createGroceryDemo, type DemoRole } from './grocery-demo-data';
import './grocery-demo.css';

function Demo() {
  const [role, setRole] = useState<DemoRole>('manager');
  const [createRequest, setCreateRequest] = useState(() => createGroceryDemo());
  const [revision, setRevision] = useState(0);
  const request = useMemo(() => createRequest(role), [createRequest, role]);
  return <main>
    <header className="demo-header">
      <a href="./?configuration=grocery-docker-auth">← Starter Kits catalog</a>
      <h1>Grocery Management System</h1>
      <p>Try the live workspace with sample inventory, orders, and receipts.</p>
    </header>
    <section className="demo-toolbar" aria-label="Interactive demo controls">
      <div>
        <fieldset>
          <legend>View as</legend>
          <button type="button" aria-pressed={role === 'manager'} onClick={() => setRole('manager')}>Manager</button>
          <button type="button" aria-pressed={role === 'cashier'} onClick={() => setRole('cashier')}>Cashier</button>
        </fieldset>
        <p>{role === 'manager' ? 'Try receiving apples from North Market Produce in Purchasing.' : 'Try barcode 012345670012 for Greek Yogurt.'}</p>
        <p>Changes stay in this tab and clear on reload.</p>
      </div>
      <div className="demo-actions">
        <button type="button" onClick={() => {
          const next = createGroceryDemo();
          setCreateRequest(() => next);
          setRevision(revision + 1);
        }}>Reset sample data</button>
        <a href="./?configuration=grocery-docker-auth#export-heading">Use this starter →</a>
      </div>
    </section>
    <OperationsRequest.Provider value={request}>
      <Grocery key={`${role}-${revision}`} user={{ id: role, email: '', role }} />
    </OperationsRequest.Provider>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Demo />);
