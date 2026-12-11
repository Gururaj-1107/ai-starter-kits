import React, { useEffect, useRef, useState } from 'react';
import { usd, type CartShelf } from '../ops/pro-ui';
import type { RetailState } from './workspace';
import editorialPhoto from './art/alder-editorial.svg';
import '../ops/cart-drawer.css';
import './storefront.css';

const photos: Record<string, string | undefined> = {
  'CAN-TOTE': 'tote', 'DESK-TRAY': 'tray', 'DOT-NOTE': 'notebook', 'SBL-PACK': 'daypack',
  'WRK-SHIRT': 'overshirt', 'RIB-CREW': 'crew', 'HBR-CAP': 'cap', 'STD-TRSR': 'trousers',
};
const collections = [
  { name: 'Apparel', sku: 'WRK-SHIRT', text: 'Everyday layers' },
  { name: 'Accessories', sku: 'CAN-TOTE', text: 'Carry essentials' },
  { name: 'Workspace', sku: 'DESK-TRAY', text: 'A considered desk' },
];

export function RetailPhoto({ sku }: { sku: string }) {
  return <span className={`retail-photo retail-photo--${photos[sku] ?? 'plain'}`} aria-hidden="true" />;
}

type Sort = 'catalog' | 'price-asc' | 'price-desc' | 'name';

export function RetailStorefront({ products, shelf, busy, error, onOrders }: {
  products: RetailState['products']; shelf: CartShelf; busy: boolean; error: string; onOrders: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('catalog');
  const [saved, setSaved] = useState(() => new Set<string>());
  const [savedOnly, setSavedOnly] = useState(false);
  const [selectedSku, setSelectedSku] = useState<string | null>(null);
  const [requested, setRequested] = useState(1);
  const catalogTitle = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const categories = [...new Set(products.map((product) => product.category))].sort((a, b) => a.localeCompare(b));
  const term = query.trim().toLowerCase();
  const filtered = products.filter((product) => (!category || product.category === category)
    && (!savedOnly || saved.has(product.sku))
    && `${product.name} ${product.category} ${product.sku} ${product.description}`.toLowerCase().includes(term));
  if (sort === 'price-asc') filtered.sort((a, b) => a.priceCents - b.priceCents);
  if (sort === 'price-desc') filtered.sort((a, b) => b.priceCents - a.priceCents);
  if (sort === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name));

  const product = products.find(({ sku }) => sku === selectedSku);
  const room = product ? shelf.remaining(product.sku) : 0;
  const units = Math.min(requested, room || 1);
  useEffect(() => {
    if (selectedSku && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selectedSku]);

  function goToCatalog(nextCategory = '', onlySaved = false) {
    setQuery('');
    setCategory(nextCategory);
    setSavedOnly(onlySaved);
    catalogTitle.current?.focus({ preventScroll: true });
    catalogTitle.current?.scrollIntoView({ block: 'start' });
  }

  function toggleSaved(sku: string) {
    setSaved((previous) => {
      const next = new Set(previous);
      if (next.has(sku)) next.delete(sku);
      else next.add(sku);
      return next;
    });
  }

  return <div className="retail-shop" id="retail-shop-top">
    <header className="retail-shop-header">
      <a href="#retail-shop-top" className="retail-wordmark">Alder <span>&amp;</span> Orbit</a>
      <nav aria-label="Shop navigation">
        <button type="button" onClick={() => goToCatalog()}>Collection</button>
        <button type="button" aria-pressed={savedOnly} onClick={() => goToCatalog('', !savedOnly)}>Saved <span>{saved.size}</span></button>
        <button type="button" onClick={onOrders}>My orders</button>
      </nav>
      <button className="retail-bag-button" type="button" aria-label={`Shopping bag, ${shelf.itemCount} ${shelf.itemCount === 1 ? 'item' : 'items'}`}
        onClick={shelf.openCart}><span className="retail-bag-icon" aria-hidden="true" /> Bag <span>{shelf.itemCount}</span></button>
    </header>

    <div className="retail-hero">
      <img className="retail-editorial" src={editorialPhoto} alt="" width="1200" height="800" fetchPriority="high" />
      <div className="retail-hero-copy">
        <p>Clothing and everyday goods</p>
        <h1>Made for<br /> the everyday.</h1>
        <a href="#retail-products-title" onClick={(event) => { event.preventDefault(); goToCatalog(); }}>Shop the collection <span aria-hidden="true">↗</span></a>
      </div>
    </div>

    {collections.some(({ name }) => categories.includes(name)) && <section className="retail-collections" aria-labelledby="retail-collections-title">
      <h2 id="retail-collections-title">Explore the collections</h2>
      <div>
        {collections.filter(({ name }) => categories.includes(name)).map(({ name, sku, text }) => <button type="button" key={name}
          onClick={() => goToCatalog(name)} aria-label={`Shop ${name.toLowerCase()}`}>
          <RetailPhoto sku={sku} />
          <span><strong>{text}</strong><small>{name} <span aria-hidden="true">↗</span></small></span>
        </button>)}
      </div>
    </section>}

    <section className="retail-catalog" aria-labelledby="retail-products-title">
      <div className="retail-catalog-head">
        <div>
          <h2 id="retail-products-title" ref={catalogTitle} tabIndex={-1}>{savedOnly ? 'Saved products' : category || 'Shop the collection'}</h2>
          <p role="status">{busy ? 'Updating catalog…' : `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}`}</p>
        </div>
        <div className="retail-catalog-filters">
          <label>Search products <input type="search" placeholder="Name or SKU" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <label>Category <select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>
            {categories.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Sort by <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="catalog">Catalog order</option><option value="price-asc">Price, low to high</option>
            <option value="price-desc">Price, high to low</option><option value="name">Name, A–Z</option>
          </select></label>
        </div>
      </div>
      {error && <p role="alert" className="retail-shop-error">{error}</p>}
      {!busy && !filtered.length && <div className="retail-shop-empty">
        <p>{savedOnly && saved.size === 0 ? 'Products you save appear here.' : products.length ? 'No products match these filters.' : 'Products appear here when a merchant adds stock.'}</p>
        {(savedOnly || query || category) && <button type="button" onClick={() => goToCatalog()}>Browse all products</button>}
      </div>}
      <div className="retail-product-grid">
        {filtered.map((item) => <article className="retail-product" key={item.sku}>
          <div className="retail-product-image">
            <button className="retail-product-view" type="button" aria-label={`View ${item.name}`} onClick={(event) => {
              returnFocus.current = event.currentTarget;
              setRequested(1);
              setSelectedSku(item.sku);
            }}><RetailPhoto sku={item.sku} /><span className="retail-view-label">View details <span aria-hidden="true">↗</span></span></button>
            <button className="retail-save" type="button" aria-label={`Save ${item.name}`} aria-pressed={saved.has(item.sku)} onClick={() => toggleSaved(item.sku)}>
              <span aria-hidden="true">{saved.has(item.sku) ? '♥' : '♡'}</span>
            </button>
          </div>
          <div className="retail-product-copy">
            <p>{item.category}</p><h3>{item.name}</h3>
            <div><strong>{usd(item.priceCents)}</strong><button type="button" aria-label={`Add ${item.name} to bag`}
              disabled={shelf.remaining(item.sku) < 1} onClick={() => shelf.add(item.sku)}>
              {shelf.quantity(item.sku) > 0 ? `+ Add · ${shelf.quantity(item.sku)} in bag` : item.stock > 0 ? '+ Add' : 'Sold out'}
            </button></div>
          </div>
        </article>)}
      </div>
    </section>

    <dialog ref={dialog} className="retail-detail" aria-labelledby="retail-detail-title"
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onClose={() => { setSelectedSku(null); returnFocus.current?.focus({ preventScroll: true }); }}>
      {product && <div className="retail-detail-layout">
        <button type="button" className="retail-detail-close" aria-label="Close product details" onClick={() => dialog.current?.close()}>×</button>
        <RetailPhoto sku={product.sku} />
        <div className="retail-detail-copy">
          <p className="retail-detail-category">{product.category}</p>
          <h2 id="retail-detail-title">{product.name}</h2>
          <p>{product.description}</p>
          <strong>{usd(product.priceCents)}</strong>
          <p className="retail-detail-meta">{product.sku} · {product.stock > 0 ? `${product.stock} available` : 'Sold out'}</p>
          <div className="retail-detail-actions">
            <div className="retail-detail-stepper" role="group" aria-label="Quantity to add">
              <button type="button" onClick={() => setRequested(units - 1)} disabled={units <= 1} aria-label="Decrease quantity to add">−</button>
              <output>{units}</output>
              <button type="button" onClick={() => setRequested(units + 1)} disabled={units >= room} aria-label="Increase quantity to add">+</button>
            </div>
            <button type="button" disabled={room < 1} onClick={() => { shelf.add(product.sku, units); setRequested(1); }}>Add to bag · {usd(product.priceCents * units)}</button>
          </div>
          <p role="status" className="retail-detail-status">{shelf.quantity(product.sku) > 0 && `${shelf.quantity(product.sku)} in your bag`}</p>
        </div>
      </div>}
    </dialog>
  </div>;
}
