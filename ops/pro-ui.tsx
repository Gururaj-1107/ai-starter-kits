import React, { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { call } from './client';
import './pro.css';

export const OperationsRequest = createContext(call);
export const useOperationsRequest = () => useContext(OperationsRequest);

export const usd = (cents: string | number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(cents) / 100);
export const dateTime = (value: string) => new Date(value).toLocaleString();

export function useDesk<T>(path: string | undefined) {
  const call = useOperationsRequest();
  const [data, setData] = useState<T>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function run(action?: () => Promise<string>) {
    if (!path) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (action) setMessage(await action());
      setData(await call<T>(path));
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => { void run(); }, [path, call]);
  function submit(event: FormEvent<HTMLFormElement>, endpoint: string, body: (form: FormData) => unknown, success: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    void run(async () => {
      await call(endpoint, 'POST', body(values));
      form.reset();
      return success;
    });
  }
  return { data, busy, error, message, run, submit };
}

export function Controls({ tabs, selected, onSelect, refresh, busy, error, message }: {
  tabs: string[]; selected: string; onSelect: (value: string) => void; refresh: () => void;
  busy: boolean; error: string; message: string;
}) {
  return <><div className="pro-toolbar"><nav aria-label="Workspace views">
    {tabs.map((tab) => <button type="button" key={tab} aria-pressed={tab === selected} onClick={() => onSelect(tab)}>{tab}</button>)}
    </nav><button type="button" disabled={busy} onClick={refresh}>Refresh data</button></div>
    {error && <p role="alert" className="pro-feedback">{error}</p>}
    <p role="status" className="pro-status">{busy ? 'Updating workspace…' : message}</p></>;
}

export function Metrics({ values }: { values: [string, ReactNode][] }) {
  return <dl className="pro-metrics">{values.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function Rows({ headings, children, caption }: { headings: string[]; children: ReactNode; caption: string }) {
  return <div className="overflow" role="region" tabIndex={0} aria-label={caption}>
    <table><caption>{caption}</caption><thead><tr>{headings.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{children}</tbody></table>
  </div>;
}

type Product = { sku: string; name: string; priceCents: number; stock: number; barcode?: string | null };
type Line = { sku: string; quantity: number };
export type CartShelf = {
  cartHref: string; quantity: (sku: string) => number; canAdd: (sku: string) => boolean; add: (sku: string) => void;
};

export function Cart({ products, busy, run, endpoint, delivery = false, barcodeScan = false, renderShelf, afterCart, onReceipt }: {
  products: Product[]; busy: boolean; run: (action: () => Promise<string>) => Promise<void>; endpoint: string;
  delivery?: boolean; barcodeScan?: boolean; onReceipt: (receipt: { id: string; totalCents: string }) => void;
  renderShelf?: (shelf: CartShelf) => ReactNode; afterCart?: ReactNode;
}) {
  const call = useOperationsRequest();
  const [lines, setLines] = useState<Line[]>([]);
  const [sku, setSku] = useState('');
  const [address, setAddress] = useState('');
  const [scanResult, setScanResult] = useState('');
  const key = useRef(crypto.randomUUID());
  const total = lines.reduce((sum, line) => sum + line.quantity * (products.find((product) => product.sku === line.sku)?.priceCents ?? 0), 0);
  const addable = products.filter((product) => product.stock > 0 && !lines.some((line) => line.sku === product.sku));
  function change(items: Line[]) {
    setLines(items);
    key.current = crypto.randomUUID();
  }
  const quantity = (sku: string) => lines.find((line) => line.sku === sku)?.quantity ?? 0;
  function canAdd(sku: string) {
    const product = products.find((entry) => entry.sku === sku);
    return !busy && Boolean(product && quantity(sku) < Math.min(1000, product.stock)
      && (lines.some((line) => line.sku === sku) || lines.length < 20));
  }
  function add(sku: string) {
    if (!canAdd(sku)) return;
    const product = products.find((entry) => entry.sku === sku)!;
    const existing = lines.find((line) => line.sku === sku);
    change(existing ? lines.map((line) => line.sku === sku ? { ...line, quantity: line.quantity + 1 } : line)
      : [...lines, { sku, quantity: 1 }]);
    setScanResult(`${product.name} added to cart.`);
  }
  const cartId = renderShelf ? `${endpoint}-cart` : undefined;
  const cart = <section id={cartId} tabIndex={cartId ? -1 : undefined}><h2>{delivery ? 'Your cart' : 'Checkout counter'}</h2>
    {barcodeScan && <form onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const barcode = String(new FormData(form).get('barcode')).trim();
      const product = products.find((entry) => entry.barcode === barcode);
      if (!product || !canAdd(product.sku)) {
        setScanResult('This barcode cannot be added. Check the product, stock, and cart limits.');
        return;
      }
      add(product.sku);
      form.reset();
    }}><label>Scan or enter barcode <input name="barcode" inputMode="numeric" required disabled={busy} /></label>
      <button disabled={busy}>Add scanned item</button>{scanResult && <p role="status">{scanResult}</p>}</form>}
    {!renderShelf && <><label>Product <select aria-label="Product" value={sku} onChange={(event) => setSku(event.target.value)} disabled={busy}>
      <option value="">Choose a product</option>{addable.map((product) => <option key={product.sku} value={product.sku}>{product.name} · {usd(product.priceCents)} · {product.stock} in stock</option>)}
    </select></label>
    <button type="button" disabled={busy || !sku || lines.length >= 20} onClick={() => { change([...lines, { sku, quantity: 1 }]); setSku(''); }}>Add to cart</button></>}
    {lines.length === 0 ? <p>Your cart is empty.</p> : <form onSubmit={(event) => {
      event.preventDefault();
      void run(async () => {
        const receipt = await call<{ id: string; totalCents: string }>(endpoint, 'POST', { key: key.current, lines, ...(delivery && { delivery: address }) });
        change([]);
        setAddress('');
        setScanResult('');
        onReceipt(receipt);
        return `${delivery ? 'Order placed' : 'Sale recorded'} for ${usd(receipt.totalCents)}.`;
      });
    }}><fieldset disabled={busy}>
      <legend>Order lines</legend>
      {lines.map((line) => {
        const item = products.find((product) => product.sku === line.sku);
        return <div className="pro-cart-line" key={line.sku}><label>{item?.name ?? line.sku} <input type="number" min={1} max={Math.min(1000, item?.stock ?? 1000)} value={line.quantity || ''} required
          onChange={(event) => change(lines.map((entry) => entry.sku === line.sku ? { ...entry, quantity: Number(event.target.value) } : entry))} /></label>
          <button type="button" onClick={() => change(lines.filter((entry) => entry.sku !== line.sku))}>Remove <span className="pro-visually-hidden">{item?.name}</span></button></div>;
      })}
      {delivery && <label>Delivery details <textarea value={address} onChange={(event) => { setAddress(event.target.value); key.current = crypto.randomUUID(); }} maxLength={500} rows={3} required /></label>}
      <p><strong>Subtotal {usd(total)}</strong></p>
      <button>{delivery ? 'Place order' : 'Complete sale'}</button>
    </fieldset></form>}
  </section>;
  return renderShelf ? <div className="pro-layout">{renderShelf({ cartHref: `#${cartId}`, quantity, canAdd, add })}
    <div className="pro-stack">{cart}{afterCart}</div></div> : cart;
}
