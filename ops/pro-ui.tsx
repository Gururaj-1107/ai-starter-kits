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
  itemCount: number; openCart: () => void;
  quantity: (sku: string) => number; remaining: (sku: string) => number; add: (sku: string, units?: number) => void;
};

export function Cart({ products, busy, run, endpoint, delivery = false, barcodeScan = false,
  renderShelf, renderPhoto, afterCart, onReceipt, error }: {
  products: Product[]; busy: boolean; run: (action: () => Promise<string>) => Promise<void>; endpoint: string;
  delivery?: boolean; barcodeScan?: boolean; error?: string;
  onReceipt: (receipt: { id: string; totalCents: string }) => void;
  renderPhoto?: (sku: string) => ReactNode;
  renderShelf?: (shelf: CartShelf) => ReactNode; afterCart?: ReactNode;
}) {
  const call = useOperationsRequest();
  const [lines, setLines] = useState<Line[]>([]);
  const [sku, setSku] = useState('');
  const [address, setAddress] = useState('');
  const [scanResult, setScanResult] = useState('');
  const key = useRef(crypto.randomUUID());
  const drawer = useRef<HTMLDialogElement>(null);
  const storefront = Boolean(renderShelf);
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + line.quantity * (products.find((product) => product.sku === line.sku)?.priceCents ?? 0), 0);
  const addable = products.filter((product) => product.stock > 0 && !lines.some((line) => line.sku === product.sku));
  function change(items: Line[]) {
    setLines(items);
    key.current = crypto.randomUUID();
  }
  function setQuantity(sku: string, quantity: number) {
    change(lines.map((line) => line.sku === sku ? { ...line, quantity } : line));
  }
  const quantity = (sku: string) => lines.find((line) => line.sku === sku)?.quantity ?? 0;
  function remaining(sku: string) {
    const stock = products.find((entry) => entry.sku === sku)?.stock ?? 0;
    if (busy || (lines.length >= 20 && !lines.some((line) => line.sku === sku))) return 0;
    return Math.max(0, Math.min(1000, stock) - quantity(sku));
  }
  function add(sku: string, units = 1) {
    const product = products.find((entry) => entry.sku === sku);
    if (!product || !Number.isInteger(units) || units < 1 || units > remaining(sku)) return;
    const existing = lines.find((line) => line.sku === sku);
    change(existing ? lines.map((line) => line.sku === sku ? { ...line, quantity: line.quantity + units } : line)
      : [...lines, { sku, quantity: units }]);
    setScanResult(`${units === 1 ? '' : `${units} × `}${product.name} added to cart.`);
  }
  const cartId = `${endpoint}-cart`;
  const orderFormId = `${cartId}-order`;
  const submitText = delivery ? 'Place order' : 'Complete sale';
  const cartBody = <>
    {barcodeScan && <form className={storefront ? 'ops-cart-scan' : undefined} onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const barcode = String(new FormData(form).get('barcode')).trim();
      const product = products.find((entry) => entry.barcode === barcode);
      if (!product || remaining(product.sku) < 1) {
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
    {lines.length === 0 ? <p className={storefront ? 'ops-cart-empty' : undefined}>Your cart is empty.</p> : <form
      id={storefront ? orderFormId : undefined} onSubmit={(event) => {
      event.preventDefault();
      void run(async () => {
        const receipt = await call<{ id: string; totalCents: string }>(endpoint, 'POST', { key: key.current, lines, ...(delivery && { delivery: address }) });
        change([]);
        setAddress('');
        setScanResult('');
        if (delivery) drawer.current?.close();
        onReceipt(receipt);
        return `${delivery ? 'Order placed' : 'Sale recorded'} for ${usd(receipt.totalCents)}.`;
      });
    }}><fieldset disabled={busy}>
      <legend className={storefront ? 'pro-visually-hidden' : undefined}>Order lines</legend>
      {lines.map((line) => {
        const item = products.find((product) => product.sku === line.sku);
        const name = item?.name ?? line.sku;
        const limit = Math.min(1000, item?.stock ?? 1000);
        const quantityInput = <input type="number" min={1} max={limit} value={line.quantity || ''} required
          aria-label={storefront ? `Quantity of ${name}` : undefined}
          onChange={(event) => setQuantity(line.sku, Number(event.target.value))} />;
        const remove = <button className={storefront ? 'ops-cart-remove' : undefined} type="button"
          onClick={() => change(lines.filter((entry) => entry.sku !== line.sku))}>
          Remove <span className="pro-visually-hidden">{name}</span>
        </button>;
        if (!storefront) return <div className="pro-cart-line" key={line.sku}><label>{name} {quantityInput}</label>{remove}</div>;
        const photo = renderPhoto?.(line.sku);
        return <div className="ops-cart-line" key={line.sku}>
          {photo && <div className="ops-cart-photo" aria-hidden="true">{photo}</div>}
          <div className="ops-cart-product"><strong>{name}</strong><small>{usd(item?.priceCents ?? 0)} each</small>{remove}</div>
          <div className="ops-cart-quantity">
            <button type="button" aria-label={`Decrease quantity of ${name}`} disabled={line.quantity <= 1}
              onClick={() => setQuantity(line.sku, line.quantity - 1)}>−</button>
            {quantityInput}
            <button type="button" aria-label={`Increase quantity of ${name}`} disabled={remaining(line.sku) < 1}
              onClick={() => add(line.sku)}>+</button>
          </div>
          <strong className="ops-cart-line-price">{usd(line.quantity * (item?.priceCents ?? 0))}</strong>
        </div>;
      })}
      {delivery && <label>Delivery details <textarea value={address} onChange={(event) => { setAddress(event.target.value); key.current = crypto.randomUUID(); }} maxLength={500} rows={3} required /></label>}
      {!storefront && <><p><strong>Subtotal {usd(total)}</strong></p><button>{submitText}</button></>}
    </fieldset></form>}
  </>;
  if (renderShelf) return <>
    {renderShelf({ itemCount, openCart: () => drawer.current?.showModal(), quantity, remaining, add })}
    <dialog ref={drawer} id={cartId} className="ops-cart-drawer" aria-labelledby={`${cartId}-title`}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="ops-cart-panel">
        <header className="ops-cart-header">
          <div><h2 id={`${cartId}-title`}>{delivery ? 'Shopping bag' : 'Cart'}</h2><p>{itemCount} {itemCount === 1 ? 'item' : 'items'}</p></div>
          <button type="button" className="ops-cart-close" aria-label="Close cart" autoFocus onClick={() => drawer.current?.close()}>×</button>
        </header>
        <div className="ops-cart-body">
          {cartBody}
          <div className="ops-cart-receipt" aria-live="polite">{afterCart}</div>
        </div>
        {(lines.length > 0 || error) && <footer className="ops-cart-footer">
          {error && <p className="ops-cart-error" role="alert">{error}</p>}
          {lines.length > 0 && <>
            <p><strong>Subtotal</strong><strong>{usd(total)}</strong></p>
            <button type="submit" form={orderFormId} disabled={busy}>{busy ? 'Updating…' : submitText}</button>
          </>}
        </footer>}
      </div>
    </dialog>
  </>;
  return <section>
    <h2>{delivery ? 'Your cart' : 'Checkout counter'}</h2>{cartBody}
  </section>;
}
