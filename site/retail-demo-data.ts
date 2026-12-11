import type { call } from '../ops/client';
import type { RetailState } from '../retail/workspace';

export type RetailRole = 'shopper' | 'merchant';
type Product = RetailState['products'][number];
type Order = RetailState['orders'][number];
type Checkout = { key: string; delivery: string; lines: { sku: string; quantity: number }[] };
type Transition = { status: 'packed' | 'cancelled' } | { status: 'shipped'; tracking: string };

export function createRetailDemo() {
  const products: Product[] = [
    { sku: 'CAN-TOTE', name: 'Canvas Market Tote', category: 'Accessories', description: 'Heavyweight canvas with a reinforced base and an inside pocket.', priceCents: 2850, stock: 24, reserved: 0 },
    { sku: 'DESK-TRAY', name: 'Maple Desk Tray', category: 'Workspace', description: 'A small organizer for keys, pens, and chargers.', priceCents: 3200, stock: 12, reserved: 0 },
    { sku: 'DOT-NOTE', name: 'Dot Grid Notebook', category: 'Stationery', description: 'A lay-flat notebook with 160 pages of recycled paper.', priceCents: 1490, stock: 56, reserved: 0 },
    { sku: 'WRK-SHIRT', name: 'Workshop Overshirt', category: 'Apparel', description: 'Rust cotton canvas with a relaxed cut and two patch pockets.', priceCents: 6800, stock: 16, reserved: 0 },
    { sku: 'RIB-CREW', name: 'Ribbed Crew', category: 'Apparel', description: 'A soft ivory rib knit with a straight hem and an easy fit.', priceCents: 4200, stock: 18, reserved: 0 },
    { sku: 'STD-TRSR', name: 'Studio Trousers', category: 'Apparel', description: 'Charcoal cotton twill with a straight leg and front pleats.', priceCents: 7400, stock: 11, reserved: 0 },
    { sku: 'SBL-PACK', name: 'Sable Daypack', category: 'Accessories', description: 'Charcoal canvas, matte zippers, and a padded interior sleeve.', priceCents: 6400, stock: 9, reserved: 0 },
    { sku: 'HBR-CAP', name: 'Harbor Cap', category: 'Accessories', description: 'Navy cotton twill with a curved brim and an adjustable strap.', priceCents: 2400, stock: 27, reserved: 0 },
  ];
  const orders: { order: Order; shopper: boolean; key: string; fingerprint: string }[] = [];
  const now = new Date().toISOString();
  orders.push({
    shopper: false, key: 'seed', fingerprint: '',
    order: {
      id: crypto.randomUUID(), delivery: 'Juniper Studio, 14 Sample Lane', status: 'shipped', tracking: 'DEMO-CARRIER-021',
      totalCents: '2850', createdAt: now, items: [{ sku: 'CAN-TOTE', name: 'Canvas Market Tote', quantity: 1, priceCents: 2850 }],
      events: ['placed', 'packed', 'shipped'].map((status, index) => ({ sequence: index + 1, status, createdAt: now })),
    },
  });

  function findProduct(sku: string) {
    const product = products.find((item) => item.sku === sku);
    if (!product) throw new Error('That product is unavailable.');
    return product;
  }

  function checkout({ key, delivery, lines }: Checkout) {
    const address = delivery.trim();
    const fingerprint = JSON.stringify({ address, lines: [...lines].sort((a, b) => a.sku.localeCompare(b.sku)) });
    const previous = orders.find((item) => item.shopper && item.key === key);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new Error('That checkout has already been recorded with different details.');
      return previous.order;
    }
    if (!address || !lines.length || new Set(lines.map(({ sku }) => sku)).size !== lines.length) throw new Error('Add products and enter delivery details.');
    const cart = lines.map(({ sku, quantity }) => {
      const product = findProduct(sku);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > product.stock - product.reserved) throw new Error(`Insufficient stock for ${product.name}.`);
      return { product, quantity };
    });
    const createdAt = new Date().toISOString();
    const order: Order = {
      id: crypto.randomUUID(), delivery: address, status: 'placed', tracking: null, createdAt,
      totalCents: String(cart.reduce((total, line) => total + line.product.priceCents * line.quantity, 0)),
      items: cart.map(({ product, quantity }) => ({ sku: product.sku, name: product.name, priceCents: product.priceCents, quantity })),
      events: [{ sequence: 1, status: 'placed', createdAt }],
    };
    for (const { product, quantity } of cart) product.reserved += quantity;
    orders.unshift({ order, shopper: true, key, fingerprint });
    return order;
  }

  function transition(id: string, input: Transition, role: RetailRole) {
    const saved = orders.find((entry) => entry.order.id === id && (role === 'merchant' || entry.shopper));
    if (!saved) throw new Error('Order not found.');
    const { order } = saved;
    const { status } = input;
    if (status !== 'cancelled' && role !== 'merchant') throw new Error('Switch to Merchant to fulfill orders.');
    if (order.status !== (status === 'shipped' ? 'packed' : 'placed')) throw new Error('This order cannot make that transition.');
    if (status === 'shipped' && !input.tracking.trim()) throw new Error('Enter a tracking reference.');
    if (status !== 'packed') {
      for (const { sku, quantity } of order.items) {
        const product = findProduct(sku);
        product.reserved -= quantity;
        if (status === 'shipped') product.stock -= quantity;
      }
    }
    order.status = status;
    order.tracking = status === 'shipped' ? input.tracking.trim() : null;
    order.events.push({ sequence: order.events.length + 1, status, createdAt: new Date().toISOString() });
    return order;
  }

  function dispatch(role: RetailRole, path: string, method: string, body: unknown): unknown {
    if (method === 'GET' && path === 'store') return {
      products: products.map((item) => ({ ...item, stock: item.stock - item.reserved })),
      orders: orders.filter((entry) => role === 'merchant' || entry.shopper).map(({ order }) => order),
    };
    if (method !== 'POST') throw new Error('This action is unavailable in the demo.');
    if (role === 'shopper' && path === 'orders') return checkout(body as Checkout);
    const [group, id, action] = path.split('/');
    if (group === 'orders' && action === 'transition') return transition(id, body as Transition, role);
    if (role !== 'merchant') throw new Error('Switch to Merchant to manage stock.');
    if (path === 'products') {
      const input = body as Omit<Product, 'stock' | 'reserved'>;
      const sku = input.sku.trim().toUpperCase();
      if (!sku || !input.name.trim() || products.some((item) => item.sku === sku)) throw new Error('Enter a product name and a unique SKU.');
      products.push({ ...input, sku, name: input.name.trim(), stock: 0, reserved: 0 });
      return { sku };
    }
    if (group === 'products' && action === 'restock') {
      const product = findProduct(id);
      const { quantity } = body as { quantity: number };
      if (!Number.isInteger(quantity) || quantity < 1 || product.stock + quantity > 10000000) throw new Error('Enter a valid restock quantity.');
      product.stock += quantity;
      return { stock: product.stock - product.reserved };
    }
    throw new Error('This action is unavailable in the demo.');
  }

  return (role: RetailRole): typeof call => async <T>(path: string, method = 'GET', body?: unknown) =>
    structuredClone(dispatch(role, path, method, body)) as T;
}
