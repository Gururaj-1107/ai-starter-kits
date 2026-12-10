import assert from 'node:assert/strict';

export async function groceryPurchasing({ get, post, race }, manager, cashier) {
  const supplier = { code: 'FARM', name: 'Test Farm', email: 'orders@farm.example' };
  const read = () => get('purchasing', manager);
  const orderState = async (id) => (await read()).orders.find((order) => order.id === id);
  const position = async (sku) => (await read()).replenishment.find((item) => item.sku === sku);
  const apple = { sku: 'TEST-BERRY', units: 6, unitCostCents: 230 };
  const other = { sku: 'WHL-BRN', units: 2, unitCostCents: 90 };
  const purchase = { key: crypto.randomUUID(), supplierCode: supplier.code, expectedOn: '2000-01-01', lines: [apple, other] };
  const delivery = (reference, lines) => ({ key: crypto.randomUUID(), reference, lines });
  const lot = (sku, code, units = 1, expiresOn = '2090-01-01') => ({ sku, code, units, expiresOn });
  const receive = (order, body, status = 201) => post(`purchase-orders/${order.id}/receive`, manager, body, status);
  const cancel = (order, status = 200) => post(`purchase-orders/${order.id}/cancel`, manager, {}, status);

  await get('purchasing', undefined, 401);
  await get('purchasing', cashier, 403);
  await post('suppliers', cashier, supplier, 403);
  await post('purchase-orders', cashier, purchase, 403);
  assert.equal((await position(apple.sku)).shortfall, '3');
  await post('suppliers', manager, supplier);
  await post('suppliers', manager, supplier, 409);
  await post('purchase-orders', manager, { ...purchase, lines: [apple, apple] }, 400);
  await post('purchase-orders', manager, { ...purchase, lines: [apple, { ...other, sku: 'UNKNOWN' }] }, 404);
  assert.equal((await read()).orders.length, 0);
  const order = await post('purchase-orders', manager, purchase);
  assert.equal((await post('purchase-orders', manager, { ...purchase, lines: [other, apple] }, 200)).id, order.id);
  await post('purchase-orders', manager, { ...purchase, expectedOn: '2090-01-01' }, 409);
  assert.equal((await orderState(order.id)).overdue, true);
  assert.equal((await position(apple.sku)).incoming, '6');
  assert.equal((await position(apple.sku)).shortfall, '0');

  const first = delivery('SLIP-01', [lot(apple.sku, 'FARM-1', 2), lot(apple.sku, 'FARM-2')]);
  await post(`purchase-orders/${order.id}/receive`, cashier, first, 403);
  await post(`purchase-orders/${order.id}/cancel`, cashier, {}, 403);
  const recorded = await receive(order, first);
  assert.equal((await receive(order, { ...first, lines: [...first.lines].reverse() }, 200)).id, recorded.id);
  await receive(order, { ...first, reference: 'NEW-REFERENCE' }, 409);
  await receive(order, { ...first, key: crypto.randomUUID() }, 409);
  const partial = await orderState(order.id);
  assert.equal(partial.status, 'partial');
  assert.deepEqual(partial.deliveries[0].lots.map(({ code, units }) => [code, units]), [['FARM-1', 2], ['FARM-2', 1]]);
  assert.equal((await position(apple.sku)).sellable, '3');
  assert.equal((await position(apple.sku)).incoming, '3');

  const valid = lot(apple.sku, 'FARM-1');
  await receive(order, delivery('SLIP-RETRY', [valid, lot(apple.sku, 'FARM-3', 3)]), 409);
  await receive(order, delivery('SLIP-RETRY', [valid, lot(apple.sku, 'FARM-2', 1, '2091-01-01')]), 409);
  assert.deepEqual(await orderState(order.id), partial);
  assert.equal((await position(apple.sku)).sellable, '3');
  await receive(order, delivery('SLIP-RETRY', [valid, lot(other.sku, 'FARM-OTHER')]));
  const attempts = await race(`purchase-orders/${order.id}/receive`, [1, 2].map((number) =>
    [manager, delivery(`SLIP-FINAL-${number}`, [lot(apple.sku, 'FARM-1', 2), lot(other.sku, 'FARM-OTHER')])]));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
  const completed = await orderState(order.id);
  assert.equal(completed.status, 'received');
  assert.equal(completed.deliveries.length, 3);
  assert.equal(completed.overdue, false);
  assert.equal((await receive(order, first, 200)).id, recorded.id);
  assert.equal((await position(apple.sku)).incoming, '0');
  assert.equal((await position(apple.sku)).sellable, '6');
  await cancel(order, 409);

  const cancellable = await post('purchase-orders', manager, { ...purchase, key: crypto.randomUUID(), lines: [apple] });
  const second = delivery('SLIP-CANCEL', [lot(apple.sku, 'FARM-4', 1, '2000-01-01')]);
  await receive(cancellable, second);
  assert.equal((await position(apple.sku)).incoming, '5');
  await cancel(cancellable);
  const closed = await orderState(cancellable.id);
  assert.equal(closed.status, 'cancelled');
  assert.equal(closed.lines[0].receivedUnits, 1);
  assert.equal((await position(apple.sku)).incoming, '0');
  assert.equal((await position(apple.sku)).sellable, '6');
  await receive(cancellable, delivery('SLIP-CLOSED', [valid]), 409);

  const inventory = await get('grocery', manager);
  assert.equal(inventory.lots.find(({ code }) => code === 'FARM-1').remaining, 5);
  assert.equal(inventory.lots.find(({ code }) => code === 'FARM-4').expired, true);
  assert.equal(inventory.movements.filter(({ deliveryReference }) => deliveryReference === 'SLIP-01').length, 2);
  const snapshot = await read();
  return async () => assert.deepEqual(await read(), snapshot);
}
