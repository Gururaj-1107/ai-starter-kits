import React, { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { dateTime, Metrics, Rows, usd, useDesk, useOperationsRequest } from '../ops/pro-ui';
import './purchasing.css';

type Supplier = { code: string; name: string; email: string | null };
type Position = { sku: string; name: string; reorderAt: number; sellable: string; incoming: string; shortfall: string };
type PurchaseLine = { sku: string; name: string; orderedUnits: number; receivedUnits: number; unitCostCents: number };
type Delivery = { id: string; reference: string; receivedAt: string; lots: { sku: string; code: string; units: number; expiresOn: string | null }[] };
type Order = {
  id: string; supplierCode: string; supplier: string; expectedOn: string; overdue: boolean;
  status: 'placed' | 'partial' | 'received' | 'cancelled'; lines: PurchaseLine[]; deliveries: Delivery[];
};
export type PurchasingState = { suppliers: Supplier[]; orders: Order[]; replenishment: Position[] };
type Desk = ReturnType<typeof useDesk<PurchasingState>>;
type DraftLine = { id: string; sku: string; units: string; unitCost: string };
const draftLine = (sku = '', units = ''): DraftLine => ({ id: crypto.randomUUID(), sku, units, unitCost: '' });
const statusLabel = { placed: 'Awaiting delivery', partial: 'Partially received', received: 'Received', cancelled: 'Cancelled' };
const isOpen = (order: Order) => order.status === 'placed' || order.status === 'partial';
const outstanding = (line: PurchaseLine) => line.orderedUnits - line.receivedUnits;
const orderNumber = (id: string) => 'PO-' + id.slice(-8).toUpperCase();
const calendar = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const dateLabel = (date: string) => calendar.format(new Date(date));

function CreateOrder({ suppliers, products, draft, setDraft, busy, run, onCreate }: {
  suppliers: Supplier[]; products: Position[]; draft: DraftLine[]; setDraft: Dispatch<SetStateAction<DraftLine[]>>;
  busy: boolean; run: Desk['run']; onCreate: (id: string) => void;
}) {
  const call = useOperationsRequest();
  const request = useRef<{ fingerprint: string; key: string }>(null);
  function update(id: string, fields: Partial<DraftLine>) {
    setDraft((entries) => entries.map((line) => line.id === id ? { ...line, ...fields } : line));
  }
  return <form onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const lines = draft.map(({ sku, units, unitCost }) => ({ sku, units: Number(units), unitCostCents: Math.round(Number(unitCost) * 100) }));
    void run(async () => {
      if (new Set(lines.map((line) => line.sku)).size !== lines.length) throw new Error('Choose each product once on a purchase order.');
      const input = { supplierCode: values.get('supplier'), expectedOn: values.get('expectedOn'), lines };
      const fingerprint = JSON.stringify(input);
      if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
      const order = await call<{ id: string }>('purchase-orders', 'POST', { ...input, key: request.current.key });
      request.current = null;
      form.reset();
      setDraft([draftLine()]);
      onCreate(order.id);
      return `${orderNumber(order.id)} created.`;
    });
  }}><fieldset disabled={busy || !suppliers.length || !products.length}>
    <legend className="pro-visually-hidden">Purchase order draft</legend>
    <div className="grocery-fields">
      <label>Supplier <select aria-label="Supplier" name="supplier" required defaultValue=""><option value="">Choose supplier</option>
        {suppliers.map((supplier) => <option key={supplier.code} value={supplier.code}>{supplier.name} · {supplier.code}</option>)}</select></label>
      <label>Expected delivery <input type="date" name="expectedOn" required /></label>
    </div>
    {draft.map((line, index) => <fieldset key={line.id} className="grocery-line">
      <legend>Order line {index + 1}</legend>
      <div className="grocery-fields grocery-lot-fields">
        <label>Product <select aria-label="Product" value={line.sku} onChange={(event) => update(line.id, { sku: event.target.value })} required><option value="">Choose product</option>
          {products.map((product) => <option key={product.sku} value={product.sku}>{product.name} · {product.sku}</option>)}</select></label>
        <label>Units <input type="number" min={1} max={100000} value={line.units} onChange={(event) => update(line.id, { units: event.target.value })} required /></label>
        <label>Unit cost ($) <input type="number" min="0.01" max="10000" step="0.01" value={line.unitCost} onChange={(event) => update(line.id, { unitCost: event.target.value })} required /></label>
      </div>
      {draft.length > 1 && <button type="button" className="grocery-secondary" onClick={() => setDraft(draft.filter(({ id }) => id !== line.id))}>Remove line {index + 1}</button>}
    </fieldset>)}
    <div className="grocery-actions">
      <button type="button" className="grocery-secondary" disabled={draft.length >= Math.min(20, products.length)} onClick={() => setDraft([...draft, draftLine()])}>Add product line</button>
      <button>Place purchase order</button>
    </div>
  </fieldset>{(!suppliers.length || !products.length) && <p>Add a supplier and an inventory product to place a purchase order.</p>}</form>;
}

function Receive({ order, run, busy }: { order: Order; run: Desk['run']; busy: boolean }) {
  const call = useOperationsRequest();
  const openLines = order.lines.filter((line) => outstanding(line) > 0);
  const [extraLots, setExtraLots] = useState<{ sku: string; id: string }[]>([]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const key = useRef(crypto.randomUUID());
  return <>
    <form onChange={() => { key.current = crypto.randomUUID(); }} onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      const lotFields = [...openLines.map(({ sku }) => ({ sku, id: sku })), ...extraLots];
      const lines = lotFields.filter(({ id }) => values.has(`units-${id}`) && (values.get(`units-${id}`) || values.get(`code-${id}`) || values.get(`expiry-${id}`)))
        .map(({ sku, id }) => ({ sku, units: Number(values.get(`units-${id}`)), code: String(values.get(`code-${id}`)).trim(), expiresOn: values.get(`expiry-${id}`) || null }));
      void run(async () => {
        if (!lines.length || lines.some((line) => !line.units || !line.code)) throw new Error('Enter the quantity and lot reference for each lot received.');
        for (const ordered of openLines) {
          const received = lines.filter(({ sku }) => sku === ordered.sku).reduce((sum, line) => sum + line.units, 0);
          if (received > outstanding(ordered)) throw new Error(`Only ${outstanding(ordered)} units of ${ordered.sku} are outstanding.`);
        }
        const reference = String(values.get('reference')).trim();
        await call(`purchase-orders/${order.id}/receive`, 'POST', { key: key.current, reference, lines });
        key.current = crypto.randomUUID();
        form.reset();
        setExtraLots([]);
        setConfirmCancel(false);
        return `Delivery ${reference} recorded.`;
      });
    }}><fieldset disabled={busy}>
      <legend>Receive delivery</legend>
      <label>Delivery reference <input name="reference" required maxLength={100} placeholder="Packing slip number" /></label>
      <p className="grocery-muted">Enter quantities for the lots that arrived. Leave any outstanding items blank.</p>
      {openLines.map((line) => <fieldset className="grocery-line" key={line.sku}>
        <legend>{line.name} · {line.sku}</legend>
        <p className="grocery-muted">{outstanding(line)} units outstanding</p>
        {[line.sku, ...extraLots.filter(({ sku }) => sku === line.sku).map(({ id }) => id)].map((id, index) =>
          <div className="grocery-fields grocery-lot-fields" key={id} role="group" aria-label={`${line.name}, lot ${index + 1}`}>
            <label>Units received <input name={`units-${id}`} type="number" min={1} max={outstanding(line)} /></label>
            <label>Lot reference <input name={`code-${id}`} maxLength={100} /></label>
            <label>Expiry date <input name={`expiry-${id}`} type="date" /></label>
            {index > 0 && <button type="button" className="grocery-secondary" onClick={() => {
              setExtraLots(extraLots.filter((lot) => lot.id !== id));
              key.current = crypto.randomUUID();
            }}>Remove lot {index + 1}</button>}
          </div>)}
        <button type="button" className="grocery-secondary" disabled={extraLots.length + openLines.length >= 100}
          onClick={() => setExtraLots([...extraLots, { sku: line.sku, id: crypto.randomUUID() }])}>Add another lot</button>
      </fieldset>)}
      <button>Record delivery</button>
    </fieldset></form>
    {confirmCancel ? <div className="grocery-cancel">
      <p>Cancel {order.lines.reduce((sum, line) => sum + outstanding(line), 0)} outstanding units on {orderNumber(order.id)}? Received lots stay in inventory.</p>
      <div className="grocery-actions">
        <button type="button" className="grocery-danger" disabled={busy} onClick={() => void run(async () => {
          await call(`purchase-orders/${order.id}/cancel`, 'POST', {});
          return `${orderNumber(order.id)} cancelled.`;
        })}>Confirm cancellation</button>
        <button type="button" className="grocery-secondary" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep order open</button>
      </div>
    </div> : <button type="button" className="grocery-secondary grocery-cancel-trigger" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancel remaining units</button>}
  </>;
}

export function Purchasing({ desk }: { desk: Desk }) {
  const { data, busy, run, submit } = desk;
  const { orders = [], suppliers = [], replenishment = [] } = data ?? {};
  const [filter, setFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [shortfallsOnly, setShortfallsOnly] = useState(true);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState(() => [draftLine()]);
  const createPanel = useRef<HTMLDetailsElement>(null);
  const active = orders.filter(isOpen);
  const visible = orders.filter((order) =>
    (filter === 'all' || (filter === 'open' && isOpen(order)) || order.status === filter)
    && `${orderNumber(order.id)} ${order.supplier} ${order.supplierCode} ${order.lines.map((line) => line.sku).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
  const order = orders.find(({ id }) => id === selected) ?? visible[0];
  const shortages = replenishment.filter((item) => Number(item.shortfall) > 0);
  const stockRows = shortfallsOnly ? shortages : replenishment;
  const supplier = suppliers.find(({ code }) => code === order?.supplierCode);

  function addShortfall(item: Position) {
    setDraft((lines) => {
      if (lines.some((line) => line.sku === item.sku)) return lines;
      const empty = lines.find((line) => !line.sku && !line.units && !line.unitCost);
      const added = draftLine(item.sku, item.shortfall);
      return empty ? lines.map((line) => line === empty ? added : line) : [...lines, added];
    });
    if (createPanel.current) {
      createPanel.current.open = true;
      createPanel.current.querySelector('summary')?.focus();
    }
  }

  return <div className="grocery-purchasing" aria-label="Grocery purchasing workspace">
    <Metrics values={[[ 'Open purchase orders', active.length ], [ 'Overdue orders', active.filter((item) => item.overdue).length ],
      [ 'Replenishment gaps', shortages.length ], [ 'Suppliers', suppliers.length ]]} />
    <div className="grocery-purchasing-grid">
      <div className="pro-stack">
        <section aria-labelledby="purchase-orders"><h2 id="purchase-orders">Purchase orders</h2>
          <div className="grocery-fields">
            <label>Find order <input type="search" value={search} placeholder="Order, supplier, or SKU"
              onChange={(event) => { setSearch(event.target.value); setSelected(''); }} /></label>
            <label>Status <select value={filter} onChange={(event) => { setFilter(event.target.value); setSelected(''); }}>
              <option value="open">Open orders</option><option value="all">Open and recent closed</option><option value="placed">Awaiting delivery</option>
              <option value="partial">Partially received</option><option value="received">Received</option><option value="cancelled">Cancelled</option>
            </select></label>
          </div>
          <ul className="grocery-order-list">{visible.map((item) => <li key={item.id}>
            <button type="button" aria-pressed={order?.id === item.id} onClick={() => setSelected(item.id)}>
              <span><strong>{item.supplier}</strong><small>{orderNumber(item.id)} · {item.lines.length} {item.lines.length === 1 ? 'product' : 'products'}</small></span>
              <span><span className="pro-table-status" data-attention={item.overdue}>{item.overdue ? 'Overdue' : statusLabel[item.status]}</span>
                <small>{dateLabel(item.expectedOn)}</small></span>
            </button>
          </li>)}</ul>
          {!visible.length && <p>{busy && !data ? 'Loading purchase orders…' : 'No purchase orders match these filters.'}</p>}
        </section>
        <section><div className="grocery-section-title"><h2>Replenishment</h2>
          <label className="grocery-checkbox"><input type="checkbox" checked={shortfallsOnly} onChange={(event) => setShortfallsOnly(event.target.checked)} /> Shortfalls only</label></div>
          <p className="grocery-muted">Shortfall is the reorder point minus sellable units and units on open orders.</p>
          <Rows caption="Replenishment by product" headings={['Product', 'Sellable', 'Incoming', 'Reorder at', 'Shortfall', 'Order']}>
            {stockRows.map((item) => <tr key={item.sku}><th scope="row">{item.name}<br /><small>{item.sku}</small></th>
              <td>{item.sellable}</td><td>{item.incoming}</td><td>{item.reorderAt}</td>
              <td><span className="pro-table-status" data-attention={Number(item.shortfall) > 0}>{item.shortfall}</span></td>
              <td>{Number(item.shortfall) > 0 && <button type="button" className="grocery-secondary grocery-shortfall" aria-label={`Order ${item.name}`}
                disabled={busy || (draft.length >= 20 && draft.every((line) => line.sku && line.sku !== item.sku))}
                onClick={() => addShortfall(item)}>Add</button>}</td></tr>)}
          </Rows>{!stockRows.length && <p>{shortfallsOnly ? 'No products need replenishment after open orders.' : 'No products in inventory.'}</p>}
        </section>
        <details ref={createPanel} className="grocery-form-panel"><summary>New purchase order</summary>
          <CreateOrder products={replenishment} {...{ suppliers, draft, setDraft, busy, run }} onCreate={(id) => {
            setFilter('open');
            setSearch('');
            setSelected(id);
            if (createPanel.current) {
              createPanel.current.open = false;
              createPanel.current.querySelector('summary')?.focus();
            }
          }} />
        </details>
        <details className="grocery-form-panel"><summary>New supplier</summary>
          <form onSubmit={(event) => submit(event, 'suppliers', (form) => ({
          code: form.get('code'), name: form.get('name'), email: form.get('email') || null,
        }), 'Supplier added.')}><fieldset disabled={busy}>
          <legend className="pro-visually-hidden">Supplier details</legend><div className="grocery-fields">
            <label>Supplier name <input name="name" required maxLength={100} /></label>
            <label>Supplier code <input name="code" required maxLength={24} pattern="[a-zA-Z0-9\-]+" /></label>
          </div>
          <label>Ordering email <input name="email" type="email" maxLength={160} /></label><button>Add supplier</button>
          </fieldset></form>
        </details>
      </div>
      <div className="pro-stack">
        {order && <section aria-labelledby="purchase-detail">
          <p className="grocery-order-number">{orderNumber(order.id)}</p>
          <div className="grocery-section-title"><h2 id="purchase-detail">{order.supplier}</h2>
            <span className="pro-table-status" data-attention={order.overdue}>{statusLabel[order.status]}</span></div>
          <p className="grocery-muted">Expected {dateLabel(order.expectedOn)}{order.overdue && ' · Overdue'}
            {supplier?.email && <> · <a href={`mailto:${supplier.email}`}>{supplier.email}</a></>}</p>
          <Rows caption="Purchase order lines" headings={['Product', 'Ordered', 'Received', order.status === 'cancelled' ? 'Cancelled' : 'Open', 'Unit cost']}>
            {order.lines.map((line) => <tr key={line.sku}><th scope="row">{line.name}<br /><small>{line.sku}</small></th><td>{line.orderedUnits}</td>
              <td>{line.receivedUnits}</td><td>{outstanding(line)}</td><td>{usd(line.unitCostCents)}</td></tr>)}
          </Rows>
          <p><strong>Order value {usd(order.lines.reduce((sum, line) => sum + line.orderedUnits * line.unitCostCents, 0))}</strong></p>
          {order.deliveries.length > 0 && <div className="grocery-deliveries"><h3>Delivery history</h3>
            {order.deliveries.map((delivery) => <details key={delivery.id}><summary>{delivery.reference} · {dateTime(delivery.receivedAt)}</summary>
              <ul>{delivery.lots.map((lot) => <li key={`${lot.sku}:${lot.code}`}>{lot.sku} · {lot.code} · {lot.units} units
                {lot.expiresOn && ` · Expires ${dateLabel(lot.expiresOn)}`}</li>)}</ul></details>)}</div>}
          {isOpen(order) && <Receive key={order.id} order={order} {...{ busy, run }} />}
        </section>}
      </div>
    </div>
  </div>;
}
