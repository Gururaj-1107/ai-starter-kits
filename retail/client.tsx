import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, call, type User } from '../ops/client';
import { Cart, Controls, dateTime, Metrics, Rows, usd, useDesk } from '../ops/pro-ui';

type Product = { sku: string; name: string; category: string; description: string; priceCents: number; stock: number; reserved: number };
type Order = { id: string; delivery: string; status: string; tracking: string | null; totalCents: string; createdAt: string;
  items: { sku: string; name: string; quantity: number; priceCents: number }[]; events: { sequence: number; status: string; createdAt: string }[] };
type State = { products: Product[]; orders: Order[] };

function Retail({ user }: { user: User }) {
  const merchant = user.role === 'merchant';
  const [view, setView] = useState(merchant ? 'Fulfillment' : 'Shop');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const { data, busy, error, message, run, submit } = useDesk<State>('store');
  const { products = [], orders = [] } = data ?? {};
  const categories = [...new Set(products.map((product) => product.category))];
  const filtered = products.filter((product) => (!category || product.category === category)
    && `${product.name} ${product.sku} ${product.description}`.toLowerCase().includes(query.trim().toLowerCase()));
  function transition(order: Order, status: string) {
    void run(async () => { await call(`orders/${order.id}/transition`, 'POST', { status }); return `Order ${status}.`; });
  }
  return <>
    <Metrics values={[["Available products", products.filter(({ stock }) => stock > 0).length], ["Placed orders", orders.filter(({ status }) => status === 'placed').length],
      ["Packed orders", orders.filter(({ status }) => status === 'packed').length], ["Shipped orders", orders.filter(({ status }) => status === 'shipped').length]]} />
    <Controls tabs={merchant ? ['Fulfillment','Catalog'] : ['Shop','My orders']} selected={view} onSelect={setView} refresh={() => void run()} {...{ busy, error, message }} />
    {!merchant && <div className="pro-layout" hidden={view !== 'Shop'}><section><h2>Store catalog</h2>
      <div className="pro-cart-line"><label>Search products <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label>Category <select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>
          {categories.map((value) => <option key={value}>{value}</option>)}</select></label></div>
      <div className="pro-items">{filtered.map((item) => <article key={item.sku}><h3>{item.name}</h3><small>{item.category} · {item.sku}</small>
        <p>{item.description}</p><strong>{usd(item.priceCents)}</strong><p>{item.stock ? `${item.stock} available` : 'Out of stock'}</p></article>)}</div>
      {!filtered.length && <p>No products match your filters.</p>}</section>
      <Cart endpoint="orders" delivery products={products} {...{ busy, run }} onReceipt={() => setView('My orders')} /></div>}
    {merchant && view === 'Catalog' && <div className="pro-layout"><section><h2>Inventory</h2><Rows caption="Available and reserved stock" headings={['Product','Price','Available','Reserved','Restock']}>
      {products.map((item) => <tr key={item.sku}><th scope="row">{item.name}<br /><small>{item.sku}</small></th><td>{usd(item.priceCents)}</td><td>{item.stock}</td><td>{item.reserved}</td>
        <td><form onSubmit={(event) => submit(event,`products/${item.sku}/restock`,(form) => ({ quantity: Number(form.get('quantity')) }), 'Stock added.')}>
          <label><span className="pro-visually-hidden">Stock units for {item.name}</span><input type="number" name="quantity" min={1} max={100000} required disabled={busy} /></label><button disabled={busy}>Add stock</button></form></td></tr>)}
    </Rows></section><form onSubmit={(event) => submit(event,'products',(form) => ({ ...Object.fromEntries(form), priceCents: Number(form.get('priceCents')) }), 'Product created.')}>
      <fieldset disabled={busy}><legend>New catalog product</legend><label>Name <input name="name" required maxLength={100} /></label><label>SKU <input name="sku" required maxLength={24} /></label>
        <label>Category <input name="category" required maxLength={100} /></label><label>Price in cents <input type="number" name="priceCents" min={1} max={1000000} required /></label>
        <label>Description <textarea name="description" required maxLength={800} rows={3} /></label><button>Create product</button></fieldset></form></div>}
    {(view === 'My orders' || view === 'Fulfillment') && <section><h2>{merchant ? 'Merchant fulfillment' : 'Your orders'}</h2>
      {!orders.length && <p>No orders yet.</p>}<div className="pro-items">{orders.map((order) => <article key={order.id}>
        <h3>Order {order.id.slice(0,8)}</h3><span className="pro-table-status">{order.status}</span> <strong>{usd(order.totalCents)}</strong>
        <p>{order.delivery}</p>{order.tracking && <p>Tracking {order.tracking}</p>}
        <ul>{order.items.map((item) => <li key={item.sku}>{item.name} × {item.quantity} · {usd(item.priceCents)}</li>)}</ul>
        {order.status === 'placed' && <><button disabled={busy} onClick={() => transition(order,'cancelled')}>Cancel order</button>
          {merchant && <button disabled={busy} onClick={() => transition(order,'packed')}>Mark packed</button>}</>}
        {merchant && order.status === 'packed' && <form onSubmit={(event) => submit(event,`orders/${order.id}/transition`,(form) => ({ status: 'shipped', tracking: form.get('tracking') }), 'Order shipped.')}>
          <label>Tracking reference <input name="tracking" required maxLength={100} disabled={busy} /></label><button disabled={busy}>Mark shipped</button></form>}
        <details><summary>Order timeline</summary><ol>{order.events.map((event) => <li key={event.sequence}>{event.status} · {dateTime(event.createdAt)}</li>)}</ol></details>
      </article>)}</div></section>}
  </>;
}

createRoot(document.getElementById('root')!).render(<OpsShell title="Retail E-commerce">{(user) => <Retail key={user.id} user={user} />}</OpsShell>);
