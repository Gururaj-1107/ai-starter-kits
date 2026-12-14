import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { usd, type CartShelf } from '../ops/pro-ui';
import heroPhoto from './art/market-hero.svg';
import type { GroceryState } from './workspace';
import './storefront.css';

const photos: Record<string, string | undefined> = {
  'ORG-APL': 'apples', 'GRK-YOG': 'yogurt', 'OAT-MLK': 'oat', 'WHL-BRN': 'bread', 'BAK-SRD': 'bread',
  'VIN-TOM': 'tomatoes', 'BLD-ORA': 'oranges', 'FRM-EGG': 'eggs', 'WLD-HNY': 'honey',
};

export function MarketPhoto({ sku }: { sku: string }) {
  const photo = photos[sku];
  return <span className={`grocery-store-photo grocery-store-photo--${photo ?? 'plain'}`} aria-hidden="true" />;
}

type Sort = 'featured' | 'price-asc' | 'price-desc' | 'name';

export function Storefront({ products, shelf, onReceipts, busy, error }: {
  products: GroceryState['products']; shelf: CartShelf; onReceipts: () => void; busy: boolean; error: string;
}) {
  const [inCart, setInCart] = useState(false);
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [sort, setSort] = useState<Sort>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedSku, setSelectedSku] = useState<string | null>(null);
  const [requested, setRequested] = useState(1);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchResults = useRef<HTMLDivElement>(null);
  const productDialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const departments = [...new Set(products.map((item) => item.department))].sort((a, b) => a.localeCompare(b));
  const activeDepartment = departments.includes(department) ? department : '';
  const term = query.trim().toLowerCase();
  const visible = products.filter((item) => (!inCart || shelf.quantity(item.sku) > 0) && (!activeDepartment || item.department === activeDepartment)
    && (!inStockOnly || Number(item.available) > 0)
    && [item.name, item.sku, item.barcode, item.department].some((value) => value?.toLowerCase().includes(term)));
  if (sort === 'price-asc') visible.sort((a, b) => a.priceCents - b.priceCents);
  if (sort === 'price-desc') visible.sort((a, b) => b.priceCents - a.priceCents);
  if (sort === 'name') visible.sort((a, b) => a.name.localeCompare(b.name));
  const showSearchResults = searchOpen && term.length > 0 && !selectedSku;
  const product = products.find((item) => item.sku === selectedSku);
  const remaining = product ? shelf.remaining(product.sku) : 0;
  const units = Math.min(requested, remaining || 1);

  useEffect(() => {
    const dialog = productDialog.current;
    if (selectedSku && dialog && !dialog.open) dialog.showModal();
  }, [selectedSku]);

  function viewProduct(sku: string, trigger: HTMLElement | null) {
    returnFocus.current = trigger;
    setSearchOpen(false);
    setRequested(1);
    setSelectedSku(sku);
  }

  function showProducts() {
    const heading = document.getElementById('grocery-products-title');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }

  function chooseDepartment(name: string, menu?: HTMLDetailsElement | null) {
    setDepartment(name);
    setInCart(false);
    setQuery('');
    setSearchOpen(false);
    if (menu) menu.open = false;
    showProducts();
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchOpen(false);
    showProducts();
  }

  function showAll(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setInStockOnly(false);
    chooseDepartment('');
  }

  return <div className="grocery-store">
    <header className="grocery-store-head">
      <div className="grocery-store-mainbar">
        <a className="grocery-store-brand" href="#grocery-market"><span className="grocery-store-mark" aria-hidden="true" /><span>Cedar &amp; Stem</span></a>
        <form className="grocery-store-search" role="search" onSubmit={submitSearch}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
          }} onKeyDown={(event) => {
            if (!showSearchResults) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              searchInput.current?.focus();
              setSearchOpen(false);
            }
            if (event.key === 'ArrowDown' && event.target === searchInput.current) {
              event.preventDefault();
              searchResults.current?.querySelector('button')?.focus();
            }
          }}>
          <label className="pro-visually-hidden" htmlFor="grocery-market-search">Find a product</label>
          <input ref={searchInput} type="search" id="grocery-market-search" placeholder="Search groceries" value={query}
            autoComplete="off" aria-controls={showSearchResults ? 'grocery-search-results' : undefined}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => { setQuery(event.target.value); setInCart(false); setDepartment(''); setSearchOpen(true); }} />
          <button className="grocery-store-search-submit" type="submit" aria-label="Search groceries"><span className="grocery-store-search-icon" aria-hidden="true" /></button>
          {showSearchResults && <div id="grocery-search-results" className="grocery-store-search-results" ref={searchResults} role="region" aria-label="Product matches">
            {visible.length ? <ul>
              {visible.slice(0, 4).map((item) => <li key={item.sku}>
                <button type="button" aria-label={`View ${item.name}`} onMouseDown={(event) => event.preventDefault()}
                  onClick={() => viewProduct(item.sku, searchInput.current)}>
                  <MarketPhoto sku={item.sku} />
                  <span><strong>{item.name}</strong><small>{item.department}</small></span>
                  <b>{usd(item.priceCents)}</b>
                </button>
              </li>)}
            </ul> : <p>No products match your search.</p>}
            {visible.length > 0 && <button type="submit" className="grocery-store-search-all" onMouseDown={(event) => event.preventDefault()}>
              {visible.length === 1 ? 'View result in catalog' : `View all ${visible.length} results`} <span aria-hidden="true">→</span>
            </button>}
          </div>}
        </form>
        <button type="button" className="grocery-store-cart" onClick={shelf.openCart} aria-label={`Cart, ${shelf.itemCount} ${shelf.itemCount === 1 ? 'item' : 'items'}`}>
          <span className="grocery-store-bag" aria-hidden="true" /> Cart <span className="grocery-store-count">{shelf.itemCount}</span>
        </button>
      </div>
      <nav className="grocery-store-nav" aria-label="Market navigation">
        <details className="grocery-store-menu" onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }
        }} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}>
          <summary>Departments</summary>
          <div className="grocery-store-menu-items">
            <button type="button" onClick={(event) => chooseDepartment('', event.currentTarget.closest('details'))}>All departments</button>
            {departments.map((name) => <button type="button" key={name}
              onClick={(event) => chooseDepartment(name, event.currentTarget.closest('details'))}>{name}</button>)}
          </div>
        </details>
        <a href="#grocery-products-title" onClick={showAll}>Shop all</a>
        <button type="button" onClick={onReceipts}>Receipts</button>
      </nav>
    </header>

    <div className="grocery-store-hero" id="grocery-market">
      <div className="grocery-store-intro">
        <p className="grocery-store-kicker">Cedar &amp; Stem Market</p>
        <h1>Good food<br /> starts here.</h1>
        <p>Fresh produce, bakery favorites, and pantry staples for whatever’s on the table.</p>
        <a className="grocery-store-cta" href="#grocery-products-title" onClick={showAll}>Shop the market <span aria-hidden="true">↗</span></a>
      </div>
      <img className="grocery-store-hero-art" src={heroPhoto} alt="" width="1200" height="800" fetchPriority="high" />
    </div>

    {departments.length > 0 && <div className="grocery-store-departments">
      <h2>Shop by department</h2>
      <div className="grocery-store-dept-list" role="group" aria-label="Product departments">
        <button type="button" aria-pressed={!activeDepartment && !inCart} onClick={() => chooseDepartment('')}>
          <span className="grocery-store-dept-all" aria-hidden="true"><span className="grocery-store-mark" /></span>All departments
        </button>
        <button type="button" aria-pressed={inCart} onClick={() => setInCart(!inCart)}>
          <span className="grocery-store-dept-all" aria-hidden="true"><span className="grocery-store-bag" /></span>In cart only
        </button>
        {departments.map((name) => {
          const category = products.filter((item) => item.department === name);
          const featured = category.find((item) => photos[item.sku]) ?? category[0];
          return <button type="button" key={name} aria-pressed={activeDepartment === name} onClick={() => chooseDepartment(name)}>
            <MarketPhoto sku={featured.sku} />{name}
          </button>;
        })}
      </div>
    </div>}

    {departments.includes('Produce') && departments.includes('Bakery') && <div className="grocery-store-featured">
      <button type="button" onClick={() => chooseDepartment('Produce')}>
        <MarketPhoto sku="ORG-APL" /><span><strong>From the produce stand</strong><span>Browse produce <span aria-hidden="true">↗</span></span></span>
      </button>
      <button type="button" onClick={() => chooseDepartment('Bakery')}>
        <MarketPhoto sku="BAK-SRD" /><span><strong>From the bakery</strong><span>Browse bakery <span aria-hidden="true">↗</span></span></span>
      </button>
    </div>}

    <section className="grocery-store-products" aria-labelledby="grocery-products-title">
      <div className="grocery-store-product-head">
        <div>
          <h2 id="grocery-products-title" tabIndex={-1}>{activeDepartment || 'Shop all groceries'}</h2>
          <p role="status">{busy ? 'Updating inventory…' : `${visible.length} ${visible.length === 1 ? 'product' : 'products'}`}</p>
        </div>
        <div className="grocery-store-filters">
          <label><input type="checkbox" checked={inStockOnly} onChange={(event) => setInStockOnly(event.target.checked)} /> In stock only</label>
          <label>Sort by <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
          <option value="featured">Featured</option><option value="price-asc">Price low to high</option>
          <option value="price-desc">Price high to low</option><option value="name">Name A–Z</option>
          </select></label>
        </div>
      </div>
      {error && <p className="grocery-store-error" role="alert">{error}</p>}
      {!visible.length && !busy && <div className="grocery-store-empty">
        <p>{products.length ? 'No products match these filters.' : 'Products appear here when a manager adds them.'}</p>
        {(query || activeDepartment || inStockOnly) && <button type="button" onClick={() => { setInStockOnly(false); chooseDepartment(''); }}>Clear filters</button>}
      </div>}
      <div className="grocery-store-grid">
        {visible.map((item) => {
          const quantity = shelf.quantity(item.sku);
          const inStock = Number(item.available) > 0;
          return <article className="grocery-store-product" key={item.sku}>
            <button className="grocery-store-product-photo" type="button" aria-label={`View ${item.name}`}
              onClick={(event) => viewProduct(item.sku, event.currentTarget)}>
              <MarketPhoto sku={item.sku} />
              <span className="grocery-store-quick-label">Quick view <span aria-hidden="true">↗</span></span>
            </button>
            <div className="grocery-store-product-copy">
              <p>{item.department}</p>
              <h3>{item.name}</h3>
              <p>{item.sku} <span aria-hidden="true">·</span> {inStock ? `${item.available} in stock` : 'Out of stock'}</p>
              <div className="grocery-store-product-actions">
                <strong>{usd(item.priceCents)}</strong>
                <button type="button" aria-label={`Add ${item.name} to cart`} disabled={shelf.remaining(item.sku) < 1} onClick={() => shelf.add(item.sku)}>
                  {quantity ? `${quantity} in cart  +` : '+ Add'}
                </button>
              </div>
            </div>
          </article>;
        })}
      </div>
    </section>
    <dialog ref={productDialog} className="grocery-store-product-dialog" aria-labelledby="grocery-detail-title"
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onClose={() => { setSelectedSku(null); returnFocus.current?.focus({ preventScroll: true }); }}>
      {product && <div className="grocery-store-detail">
        <button type="button" className="grocery-store-detail-close" aria-label="Close product details" onClick={() => productDialog.current?.close()}>×</button>
        <MarketPhoto sku={product.sku} />
        <div className="grocery-store-detail-copy">
          <p className="grocery-store-detail-department">{product.department}</p>
          <h2 id="grocery-detail-title">{product.name}</h2>
          <p className="grocery-store-detail-price">{usd(product.priceCents)} <small>each</small></p>
          <dl>
            <div><dt>Availability</dt><dd>{Number(product.available) > 0 ? `${product.available} in stock` : 'Out of stock'}</dd></div>
            <div><dt>SKU</dt><dd>{product.sku}</dd></div>
            {product.barcode && <div><dt>Barcode</dt><dd>{product.barcode}</dd></div>}
          </dl>
          <div className="grocery-store-detail-purchase">
            <div role="group" className="grocery-store-detail-stepper" aria-label="Quantity to add">
              <button type="button" disabled={units <= 1} aria-label="Decrease quantity to add" onClick={() => setRequested(units - 1)}>−</button>
              <output>{units}</output>
              <button type="button" disabled={units >= remaining} aria-label="Increase quantity to add" onClick={() => setRequested(units + 1)}>+</button>
            </div>
            <button type="button" disabled={remaining < 1} onClick={() => { shelf.add(product.sku, units); setRequested(1); }}>
              Add to cart <span>{usd(product.priceCents * units)}</span>
            </button>
          </div>
          <p className="grocery-store-detail-status" role="status">
            {shelf.quantity(product.sku) > 0 && `${shelf.quantity(product.sku)} in your cart`}
          </p>
        </div>
      </div>}
    </dialog>
  </div>;
}
