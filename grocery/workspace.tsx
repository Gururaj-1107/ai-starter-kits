import React, { useState } from 'react';
import type { User } from '../ops/client';
import { Cart, Controls, dateTime, Metrics, Rows, usd, useDesk, useOperationsRequest } from '../ops/pro-ui';
import { Purchasing, type PurchasingState } from './purchasing-view';
import { MarketPhoto, Storefront } from './storefront';
import '../ops/cart-drawer.css';

type Product = { sku: string; name: string; barcode: string | null; department: string; priceCents: number; reorderAt: number; available: string };
type Lot = { id: string; sku: string; code: string; expiresOn: string | null; remaining: number; expired: boolean | null; expiringSoon: boolean | null };
type Receipt = { id: string; totalCents: string; createdAt: string; allocations: { sequence: number; sku: string; code: string; units: number; priceCents: number }[] };
export type GroceryState = { products: Product[]; lots: Lot[]; sales: Receipt[]; movements: { id: string; sku: string; code: string; kind: string; units: number; deliveryReference: string | null; createdAt: string }[] };

export function Grocery({ user }: { user: User }) {
  const call = useOperationsRequest();
  const manager = user.role === 'manager';
  const [view, setView] = useState(manager ? 'Inventory' : 'Checkout');
  const [query, setQuery] = useState('');
  const [lotFilter, setLotFilter] = useState('all');
  const [receipt, setReceipt] = useState<{ id: string; totalCents: string }>();
  const inventory = useDesk<GroceryState>('grocery');
  const { data, busy, run, submit } = inventory;
  const inPurchasing = manager && view === 'Purchasing';
  const purchasing = useDesk<PurchasingState>(inPurchasing ? 'purchasing' : undefined);
  const currentDesk = inPurchasing ? purchasing : inventory;
  const { products = [], lots = [], sales = [], movements = [] } = data ?? {};
  const filtered = products.filter((item) => `${item.name} ${item.sku} ${item.barcode ?? ''} ${item.department}`.toLowerCase().includes(query.trim().toLowerCase()));
  const visibleLots = lots.filter((lot) => lotFilter === 'all' || (lotFilter === 'expired' && lot.expired)
    || (lotFilter === 'soon' && lot.expiringSoon) || (lotFilter === 'undated' && !lot.expiresOn));
  return <>
    {manager && view === 'Inventory' && <Metrics values={[['Products', products.length], ['At reorder level', products.filter((item) => Number(item.available) <= item.reorderAt).length],
      ['Expiring in 7 days', lots.filter((lot) => lot.expiringSoon).length], ['Expired lots', lots.filter((lot) => lot.expired).length]]} />}
    {(manager || view !== 'Checkout') && <Controls tabs={manager ? ['Inventory', 'Purchasing', 'Checkout', 'Activity'] : ['Checkout', 'Activity']} selected={view} onSelect={(next) => {
      if (inPurchasing && next !== 'Purchasing') void run();
      setView(next);
    }} refresh={() => void currentDesk.run()} busy={currentDesk.busy} error={currentDesk.error} message={currentDesk.message} />}
    {manager && <div hidden={!inPurchasing}><Purchasing desk={purchasing} /></div>}
    {manager && view === 'Inventory' && <div className="pro-layout">
      <div className="pro-stack"><section><h2>Stock position</h2>
        <label>Find a product or department <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <Rows caption="Products and replenishment" headings={['Product','Department','Price','Sellable','Reorder point']}>
          {filtered.map((item) => <tr key={item.sku}><th scope="row">{item.name}<br /><small>{item.sku}</small></th>
            <td><details className="grocery-department-edit"><summary>{item.department}</summary>
              <form onSubmit={(event) => submit(event, `products/${item.sku}/department`, (form) => ({ department: form.get('department') }), 'Department updated.')}>
                <label>Department for {item.name} <input key={item.department} name="department" required defaultValue={item.department} maxLength={40} /></label>
                <button disabled={busy}>Save department</button>
              </form></details></td><td>{usd(item.priceCents)}</td>
            <td><span className="pro-table-status" data-attention={Number(item.available) <= item.reorderAt}>{item.available}</span></td><td>{item.reorderAt}</td></tr>)}
        </Rows>{!filtered.length && <p>No matching products.</p>}</section>
        <section><h2>Lot inventory</h2><label>Expiry window <select value={lotFilter} onChange={(event) => setLotFilter(event.target.value)}>
          <option value="all">All lots</option><option value="expired">Expired</option>
          <option value="soon">Expires within 7 days</option><option value="undated">No expiry date</option>
        </select></label><Rows caption="Available and expired lots" headings={['Lot','Expiry','Units','Action']}>
          {visibleLots.map((lot) => <tr key={lot.id}><th scope="row">{lot.sku}<br /><small>{lot.code}</small></th><td>{lot.expiresOn ?? 'No expiry'}
            {(lot.expired || lot.expiringSoon) && <><br /><span className="pro-table-status" data-attention>{lot.expired ? 'Expired' : 'Expiring soon'}</span></>}</td>
            <td>{lot.remaining}</td><td>{lot.expired && <button type="button" disabled={busy} onClick={() => void run(async () => {
              await call(`lots/${lot.id}/discard`, 'POST', {}); return 'Expired lot removed from inventory.';
            })}>Discard expired lot</button>}</td></tr>)}
        </Rows>{!visibleLots.length && <p>No lots in this expiry window.</p>}</section></div>
      <div className="pro-stack">
        <form onSubmit={(event) => submit(event,'products',(form) => ({ ...Object.fromEntries(form), barcode: form.get('barcode') || null,
          priceCents: Number(form.get('priceCents')), reorderAt: Number(form.get('reorderAt')) }), 'Product created.')}><fieldset disabled={busy}>
          <legend>New product</legend><label>Name <input name="name" required maxLength={100} /></label><label>SKU <input name="sku" required maxLength={24} /></label>
          <label>Department <input name="department" defaultValue="General" required maxLength={40} /></label>
          <label>Barcode <input name="barcode" inputMode="numeric" pattern="[0-9]{8,14}" /></label><label>Price in cents <input type="number" name="priceCents" min={1} max={1000000} required /></label>
          <label>Reorder point <input type="number" name="reorderAt" min={0} max={100000} required /></label><button>Create product</button>
        </fieldset></form>
        <form onSubmit={(event) => submit(event,'lots',(form) => ({ ...Object.fromEntries(form), expiresOn: form.get('expiresOn') || null,
          units: Number(form.get('units')) }), 'Lot received.')}><fieldset disabled={busy || !products.length}>
          <legend>Receive without a purchase order</legend><label>Product <select name="sku">{products.map((item) => <option key={item.sku} value={item.sku}>{item.name}</option>)}</select></label>
          <label>Lot reference <input name="code" required maxLength={100} /></label><label>Expiry date <input type="date" name="expiresOn" /></label>
          <label>Units received <input type="number" name="units" min={1} max={100000} required /></label><button>Receive lot</button>
        </fieldset></form>
      </div>
    </div>}
    <div className="grocery-checkout" hidden={view !== 'Checkout'}>
      <Cart endpoint="checkout" barcodeScan products={products.map((item) => ({ ...item, stock: Number(item.available) }))} {...{ busy, run }}
        error={inventory.error} renderPhoto={(sku) => <MarketPhoto sku={sku} />}
        renderShelf={(shelf) => <Storefront products={products} shelf={shelf} busy={busy} error={inventory.error} onReceipts={() => setView('Activity')} />}
        onReceipt={setReceipt} afterCart={receipt && <section><h2>Last receipt</h2><p><strong>{usd(receipt.totalCents)}</strong></p><code>{receipt.id}</code></section>} />
    </div>
    {view === 'Activity' && <><section><h2>Recent receipts</h2><Rows caption="Recent sales" headings={['Receipt','Total','Recorded','Lot trace']}>
      {sales.map((sale) => <tr key={sale.id}><th scope="row">{sale.id.slice(0,8)}</th><td>{usd(sale.totalCents)}</td><td>{dateTime(sale.createdAt)}</td>
        <td><details><summary>Lot allocations</summary><ul>{sale.allocations.map((line) => <li key={line.sequence}>{line.sku} · {line.code} · {line.units} × {usd(line.priceCents)}</li>)}</ul></details></td></tr>)}
    </Rows>{!sales.length && <p>No sales recorded.</p>}</section>
    {manager && <section><h2>Stock movement journal</h2><Rows caption="Recent lot movements" headings={['SKU','Lot','Movement','Delivery','Units','Recorded']}>
      {movements.map((entry) => <tr key={entry.id}><th scope="row">{entry.sku}</th><td>{entry.code}</td><td>{entry.kind}</td>
        <td>{entry.deliveryReference ?? '—'}</td><td>{entry.units}</td><td>{dateTime(entry.createdAt)}</td></tr>)}
    </Rows></section>}</>}
  </>;
}
