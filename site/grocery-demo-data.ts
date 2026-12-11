import type { call } from '../ops/client';
import type { GroceryState } from '../grocery/workspace';
import type { PurchasingState } from '../grocery/purchasing-view';

export type DemoRole = 'manager' | 'cashier';
type Product = Omit<GroceryState['products'][number], 'available'>;
type Lot = Omit<GroceryState['lots'][number], 'expired' | 'expiringSoon'>;
type Receipt = GroceryState['sales'][number];
type Order = PurchasingState['orders'][number];
type Supplier = PurchasingState['suppliers'][number];
type IncomingLot = Pick<Lot, 'sku' | 'code' | 'expiresOn'> & { units: number };
type OrderInput = { key: string; supplierCode: string; expectedOn: string; lines: { sku: string; units: number; unitCostCents: number }[] };
type CheckoutInput = { key: string; lines: { sku: string; quantity: number }[] };

function demand<T>(value: T | null | undefined | false, message: string): T {
  if (!value) throw new Error(message);
  return value;
}

export function createGroceryDemo() {
  function day(offset: number) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  }
  const today = day(0);
  const isExpired = (lot: Lot) => lot.expiresOn !== null && lot.expiresOn < today;
  const isOpen = (order: Order) => order.status === 'placed' || order.status === 'partial';
  const products: Product[] = [
    { sku: 'ORG-APL', name: 'Organic Apples', barcode: '012345670029', priceCents: 189, reorderAt: 20, department: 'Produce' },
    { sku: 'GRK-YOG', name: 'Greek Yogurt', barcode: '012345670012', priceCents: 549, reorderAt: 12, department: 'Dairy' },
    { sku: 'OAT-MLK', name: 'Oat Milk', barcode: '012345670036', priceCents: 429, reorderAt: 15, department: 'Drinks' },
    { sku: 'WHL-BRN', name: 'Wholegrain Bread', barcode: null, priceCents: 375, reorderAt: 10, department: 'Bakery' },
    { sku: 'VIN-TOM', name: 'Vine Tomatoes', barcode: null, priceCents: 349, reorderAt: 5, department: 'Produce' },
    { sku: 'BLD-ORA', name: 'Blood Oranges', barcode: null, priceCents: 425, reorderAt: 5, department: 'Produce' },
    { sku: 'FRM-EGG', name: 'Farm Eggs', barcode: null, priceCents: 475, reorderAt: 5, department: 'Dairy' },
    { sku: 'WLD-HNY', name: 'Wildflower Honey', barcode: null, priceCents: 850, reorderAt: 4, department: 'Pantry' },
  ];
  const lots: Lot[] = [];
  const sales: { receipt: Receipt; role: DemoRole; key: string }[] = [];
  const movements: GroceryState['movements'] = [];
  const suppliers: Supplier[] = [
    { code: 'DEMO-FARMS', name: 'North Market Produce', email: 'orders@north-market.example' },
    { code: 'DEMO-DAIRY', name: 'Valley Dairy Co.', email: 'dispatch@valley-dairy.example' },
  ];
  const orders: Order[] = [];
  const orderKeys = new Map<string, Order>();
  const deliveryKeys = new Map<string, Order['deliveries'][number]>();

  function journal(lot: Lot, kind: string, units: number, deliveryReference: string | null = null) {
    movements.unshift({ id: crypto.randomUUID(), sku: lot.sku, code: lot.code, kind, units, deliveryReference, createdAt: new Date().toISOString() });
  }

  function receiveLot({ sku, code, expiresOn, units }: IncomingLot, deliveryReference: string | null, existing?: Lot) {
    const lot = existing ?? { id: crypto.randomUUID(), sku, code, expiresOn, remaining: 0 };
    lot.remaining += units;
    if (!existing) lots.push(lot);
    journal(lot, 'receive', units, deliveryReference);
    return lot;
  }

  function sellableLots(sku: string) {
    return lots.filter((lot) => lot.sku === sku && lot.remaining > 0 && !isExpired(lot))
      .sort((a, b) => (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999'));
  }

  function checkout({ key, lines }: CheckoutInput, role: DemoRole) {
    const previous = sales.find((sale) => sale.key === key && sale.role === role);
    if (previous) return previous.receipt;
    const cart = lines.map(({ sku, quantity }) => {
      const product = demand(products.find((entry) => entry.sku === sku), 'That product is unavailable.');
      const available = sellableLots(sku);
      if (available.reduce((sum, lot) => sum + lot.remaining, 0) < quantity) throw new Error(`Insufficient sellable stock for ${sku}.`);
      return { product, quantity, available };
    });
    let total = 0;
    const allocations: Receipt['allocations'] = [];
    for (const { product, quantity, available } of cart) {
      let remaining = quantity;
      for (const lot of available) {
        const units = Math.min(remaining, lot.remaining);
        lot.remaining -= units;
        journal(lot, 'sale', units);
        allocations.push({ sku: lot.sku, code: lot.code, units, priceCents: product.priceCents, sequence: allocations.length + 1 });
        total += units * product.priceCents;
        remaining -= units;
        if (!remaining) break;
      }
    }
    const receipt = { id: crypto.randomUUID(), totalCents: String(total), createdAt: new Date().toISOString(), allocations };
    sales.unshift({ receipt, role, key });
    return receipt;
  }

  function order({ key, supplierCode, expectedOn, lines }: OrderInput) {
    const previous = orderKeys.get(key);
    if (previous) return previous;
    const supplier = demand(suppliers.find((entry) => entry.code === supplierCode), 'Choose a supplier.');
    const saved: Order = {
      id: crypto.randomUUID(), supplierCode, supplier: supplier.name, expectedOn, overdue: expectedOn < today,
      status: 'placed', deliveries: [], lines: lines.map(({ sku, units, unitCostCents }) => ({
        sku, name: demand(products.find((entry) => entry.sku === sku), 'Choose a product.').name,
        orderedUnits: units, receivedUnits: 0, unitCostCents,
      })),
    };
    orders.unshift(saved);
    orderKeys.set(key, saved);
    return saved;
  }

  function receive(saved: Order, { key, reference, lines }: { key: string; reference: string; lines: IncomingLot[] }) {
    const previous = deliveryKeys.get(key);
    if (previous) return previous;
    if (!isOpen(saved) || saved.deliveries.some((item) => item.reference === reference)) throw new Error('This delivery cannot be recorded on the order.');
    const seen = new Set<string>();
    const planned = lines.map((line) => {
      const item = demand(saved.lines.find(({ sku }) => sku === line.sku), 'The product is not on this order.');
      const units = lines.filter(({ sku }) => sku === line.sku).reduce((sum, lot) => sum + lot.units, 0);
      if (units > item.orderedUnits - item.receivedUnits) throw new Error(`The amount exceeds the outstanding quantity for ${line.sku}.`);
      const identity = JSON.stringify([line.sku, line.code]);
      if (seen.has(identity)) throw new Error('Combine quantities for the same lot.');
      seen.add(identity);
      const existing = lots.find((lot) => lot.sku === line.sku && lot.code === line.code);
      if (existing && existing.expiresOn !== line.expiresOn) throw new Error(`Lot ${line.code} already has a different expiry date.`);
      return { line, item, existing };
    });
    for (const { line, item, existing } of planned) {
      receiveLot(line, reference, existing);
      item.receivedUnits += line.units;
    }
    saved.status = saved.lines.every((line) => line.receivedUnits === line.orderedUnits) ? 'received' : 'partial';
    saved.overdue = isOpen(saved) && saved.expectedOn < today;
    const delivery = { id: crypto.randomUUID(), reference, receivedAt: new Date().toISOString(), lots: lines };
    saved.deliveries.unshift(delivery);
    deliveryKeys.set(key, delivery);
    return delivery;
  }

  function grocery(role: DemoRole): GroceryState {
    return {
      products: products.map((product) => ({ ...product, available: String(sellableLots(product.sku).reduce((sum, lot) => sum + lot.remaining, 0)) })),
      lots: lots.filter((lot) => lot.remaining > 0).map((lot) => ({
        ...lot, expired: isExpired(lot), expiringSoon: !isExpired(lot) && lot.expiresOn !== null && lot.expiresOn <= day(7),
      })),
      sales: sales.filter((sale) => role === 'manager' || sale.role === role).map(({ receipt }) => receipt),
      movements: role === 'manager' ? movements : [],
    };
  }

  function purchasing(): PurchasingState {
    return {
      suppliers, orders: [...orders].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || a.expectedOn.localeCompare(b.expectedOn)),
      replenishment: grocery('manager').products.map(({ sku, name, available, reorderAt }) => {
        const incoming = orders.filter(isOpen).flatMap((saved) => saved.lines).filter((line) => line.sku === sku)
          .reduce((total, line) => total + line.orderedUnits - line.receivedUnits, 0);
        return { sku, name, reorderAt, sellable: available, incoming: String(incoming), shortfall: String(Math.max(0, reorderAt - Number(available) - incoming)) };
      }),
    };
  }

  receiveLot({ sku: 'ORG-APL', code: 'APL-C19', expiresOn: day(-1), units: 6 }, null);
  receiveLot({ sku: 'ORG-APL', code: 'APL-C21', expiresOn: day(5), units: 18 }, null);
  receiveLot({ sku: 'GRK-YOG', code: 'YOG-B42', expiresOn: day(3), units: 8 }, null);
  receiveLot({ sku: 'GRK-YOG', code: 'YOG-B44', expiresOn: day(11), units: 22 }, null);
  receiveLot({ sku: 'OAT-MLK', code: 'OAT-D83', expiresOn: null, units: 26 }, null);
  receiveLot({ sku: 'WHL-BRN', code: 'BRN-A11', expiresOn: day(2), units: 2 }, null);
  receiveLot({ sku: 'VIN-TOM', code: 'TOM-DEMO', expiresOn: day(5), units: 14 }, null);
  receiveLot({ sku: 'BLD-ORA', code: 'ORA-DEMO', expiresOn: day(14), units: 22 }, null);
  receiveLot({ sku: 'FRM-EGG', code: 'EGG-DEMO', expiresOn: day(11), units: 12 }, null);
  receiveLot({ sku: 'WLD-HNY', code: 'HNY-DEMO', expiresOn: null, units: 16 }, null);
  order({ key: 'dairy', supplierCode: 'DEMO-DAIRY', expectedOn: day(-1), lines: [{ sku: 'GRK-YOG', units: 16, unitCostCents: 310 }] });
  const apples = order({ key: 'farms', supplierCode: 'DEMO-FARMS', expectedOn: day(1), lines: [{ sku: 'ORG-APL', units: 24, unitCostCents: 95 }] });
  receive(apples, { key: 'fruit-delivery', reference: 'NM-1057', lines: [{ sku: 'ORG-APL', code: 'APL-C23', units: 8, expiresOn: day(8) }] });
  checkout({ key: 'demo-sale', lines: [{ sku: 'GRK-YOG', quantity: 1 }] }, 'cashier');

  return function forRole(role: DemoRole): typeof call {
    function dispatch(path: string, method: string, body: unknown): unknown {
      if (method === 'GET' && path === 'grocery') return grocery(role);
      if (method === 'POST' && path === 'checkout') return checkout(body as CheckoutInput, role);
      if (role !== 'manager') throw new Error('Switch to Manager for inventory and purchasing.');
      if (method === 'GET' && path === 'purchasing') return purchasing();
      if (method === 'POST' && path === 'products') {
        const input = body as Product;
        const sku = input.sku.trim().toUpperCase();
        if (!input.name.trim() || !sku) throw new Error('Enter a product name and SKU.');
        if (products.some((entry) => entry.sku === sku || (input.barcode && entry.barcode === input.barcode))) throw new Error('That SKU or barcode is already in use.');
        products.push({ ...input, sku, name: input.name.trim(), department: input.department?.trim() || 'General' });
        return { sku };
      }
      if (method === 'POST' && path === 'lots') {
        const line = body as IncomingLot;
        if (!line.code.trim() || lots.some((lot) => lot.sku === line.sku && lot.code === line.code)) throw new Error('Enter a new lot reference.');
        return receiveLot(line, null);
      }
      if (method === 'POST' && path === 'suppliers') {
        const input = body as Supplier;
        const code = input.code.trim().toUpperCase();
        if (!code || !input.name.trim() || suppliers.some((entry) => entry.code === code)) throw new Error('Enter a supplier name and a unique code.');
        suppliers.push({ ...input, code, name: input.name.trim() });
        return { code };
      }
      if (method === 'POST' && path === 'purchase-orders') return order(body as OrderInput);
      const [group, id, action] = path.split('/');
      if (method === 'POST' && group === 'products' && action === 'department') {
        const product = demand(products.find((item) => item.sku === id), 'Product not found.');
        product.department = demand((body as { department: string }).department.trim(), 'Enter a department.');
        return { sku: id, department: product.department };
      }
      if (method === 'POST' && group === 'lots' && action === 'discard') {
        const lot = demand(lots.find((item) => item.id === id && isExpired(item) && item.remaining > 0), 'The lot has no expired stock.');
        journal(lot, 'discard', lot.remaining);
        lot.remaining = 0;
        return { discarded: true };
      }
      if (method === 'POST' && group === 'purchase-orders') {
        const saved = demand(orders.find((item) => item.id === id), 'Purchase order not found.');
        if (action === 'receive') return receive(saved, body as Parameters<typeof receive>[1]);
        if (action === 'cancel' && isOpen(saved)) {
          saved.status = 'cancelled';
          saved.overdue = false;
          return saved;
        }
      }
      throw new Error('This action is unavailable in the demo.');
    }

    return async function request<T>(path: string, method = 'GET', body?: unknown) {
      return structuredClone(dispatch(path, method, body)) as T;
    };
  };
}
