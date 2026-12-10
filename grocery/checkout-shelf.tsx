import React, { useState, type ReactNode } from 'react';
import { usd, type CartShelf } from '../ops/pro-ui';
import type { GroceryState } from './workspace';
import './checkout-shelf.css';

export function CheckoutShelf({ products, shelf, renderPhoto }: {
  products: GroceryState['products']; shelf: CartShelf; renderPhoto?: (sku: string) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const departments = [...new Set(products.map((product) => product.department))].sort((a, b) => a.localeCompare(b));
  const activeDepartment = departments.includes(department) ? department : '';
  const term = query.trim().toLowerCase();
  const visible = products.filter((product) => (!activeDepartment || product.department === activeDepartment)
    && [product.name, product.sku, product.barcode, product.department].some((value) => value?.toLowerCase().includes(term)));
  return <section className="grocery-shelf" aria-labelledby="grocery-shelf-title">
    <div className="grocery-shelf-heading">
      <h2 id="grocery-shelf-title">Sellable products</h2>
      <a className="grocery-cart-link" href={shelf.cartHref}>View cart</a>
    </div>
    <label>Find a product <input type="search" value={query} placeholder="Name, SKU, or barcode"
      onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="grocery-departments" role="group" aria-label="Product departments">
      <button type="button" aria-pressed={!activeDepartment} onClick={() => setDepartment('')}>All departments</button>
      {departments.map((name) => <button type="button" key={name} aria-pressed={activeDepartment === name}
        onClick={() => setDepartment(name)}>{name}</button>)}
    </div>
    {visible.length ? <div className="grocery-shelf-grid">
      {visible.map((product) => {
        const quantity = shelf.quantity(product.sku);
        const available = Number(product.available);
        const photo = renderPhoto?.(product.sku);
        return <article className="grocery-shelf-card" key={product.sku}>
          {photo}
          <div className="grocery-shelf-copy">
            <p className="grocery-department-name">{product.department}</p>
            <h3>{product.name}</h3>
            <p className="grocery-shelf-sku">{product.sku}</p>
            <div className="grocery-shelf-price"><strong>{usd(product.priceCents)}</strong>
              <span>{available > 0 ? `${available} sellable` : 'Out of stock'}</span></div>
            <button type="button" aria-label={`Add ${product.name} to cart`} disabled={!shelf.canAdd(product.sku)}
              onClick={() => shelf.add(product.sku)}>
              {quantity > 0 ? `Add one · ${quantity} in cart` : 'Add to cart'}
            </button>
          </div>
        </article>;
      })}
    </div> : <div className="grocery-shelf-empty"><p>{products.length ? 'No products match your filters.' : 'Products appear here when a manager adds them.'}</p>
      {(query || activeDepartment) && <button type="button" onClick={() => { setQuery(''); setDepartment(''); }}>Clear filters</button>}
    </div>}
  </section>;
}
