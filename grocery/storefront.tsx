import React, { useState, type FormEvent } from 'react';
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
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [sort, setSort] = useState<Sort>('featured');
  const departments = [...new Set(products.map((item) => item.department))].sort((a, b) => a.localeCompare(b));
  const activeDepartment = departments.includes(department) ? department : '';
  const term = query.trim().toLowerCase();
  const visible = products.filter((item) => (!activeDepartment || item.department === activeDepartment)
    && [item.name, item.sku, item.barcode, item.department].some((value) => value?.toLowerCase().includes(term)));
  if (sort === 'price-asc') visible.sort((a, b) => a.priceCents - b.priceCents);
  if (sort === 'price-desc') visible.sort((a, b) => b.priceCents - a.priceCents);
  if (sort === 'name') visible.sort((a, b) => a.name.localeCompare(b.name));

  function showProducts() {
    const heading = document.getElementById('grocery-products-title');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }

  function chooseDepartment(name: string, menu?: HTMLDetailsElement | null) {
    setDepartment(name);
    setQuery('');
    if (menu) menu.open = false;
    showProducts();
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    showProducts();
  }

  function showAll(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    chooseDepartment('');
  }

  return <div className="grocery-store">
    <header className="grocery-store-head">
      <div className="grocery-store-mainbar">
        <a className="grocery-store-brand" href="#grocery-market"><span className="grocery-store-mark" aria-hidden="true" /><span>Cedar &amp; Stem</span></a>
        <form className="grocery-store-search" role="search" onSubmit={submitSearch}>
          <label className="pro-visually-hidden" htmlFor="grocery-market-search">Find a product</label>
          <input type="search" id="grocery-market-search" placeholder="Search groceries" value={query}
            onChange={(event) => { setQuery(event.target.value); setDepartment(''); }} />
          <button type="submit" aria-label="Search groceries"><span className="grocery-store-search-icon" aria-hidden="true" /></button>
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
        <button type="button" aria-pressed={!activeDepartment} onClick={() => chooseDepartment('')}>
          <span className="grocery-store-dept-all" aria-hidden="true"><span className="grocery-store-mark" /></span>All departments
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
        <label>Sort by <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
          <option value="featured">Featured</option><option value="price-asc">Price low to high</option>
          <option value="price-desc">Price high to low</option><option value="name">Name A–Z</option>
        </select></label>
      </div>
      {error && <p className="grocery-store-error" role="alert">{error}</p>}
      {!visible.length && !busy && <div className="grocery-store-empty">
        <p>{products.length ? 'No products match your search.' : 'Products appear here when a manager adds them.'}</p>
        {(query || activeDepartment) && <button type="button" onClick={() => chooseDepartment('')}>Clear filters</button>}
      </div>}
      <div className="grocery-store-grid">
        {visible.map((item) => {
          const quantity = shelf.quantity(item.sku);
          const inStock = Number(item.available) > 0;
          return <article className="grocery-store-product" key={item.sku}>
            <MarketPhoto sku={item.sku} />
            <div className="grocery-store-product-copy">
              <p>{item.department}</p>
              <h3>{item.name}</h3>
              <p>{item.sku} <span aria-hidden="true">·</span> {inStock ? `${item.available} in stock` : 'Out of stock'}</p>
              <div className="grocery-store-product-actions">
                <strong>{usd(item.priceCents)}</strong>
                <button type="button" aria-label={`Add ${item.name} to cart`} disabled={!shelf.canAdd(item.sku)} onClick={() => shelf.add(item.sku)}>
                  {quantity ? `${quantity} in cart  +` : '+ Add'}
                </button>
              </div>
            </div>
          </article>;
        })}
      </div>
    </section>
  </div>;
}
