import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

function api(origin) {
  return {
    get: async (path, cookie, status = 200) => (await request(origin, path, { cookie, status })).data,
    post: async (path, cookie, body, status = 201) => (await request(origin, path, { method: 'POST', cookie, body, status })).data,
    race: (path, calls) => Promise.all(calls.map(async ([cookie, body]) => {
      const response = await fetch(`${origin}/api/${path}`, { method: 'POST', headers: {
        Origin: origin, Cookie: cookie, Connection: 'close', 'Content-Type': 'application/json',
      }, body: JSON.stringify(body) }).catch((cause) => { throw new Error(`Concurrent POST ${path} connection failed`, { cause }); });
      return { cookie, status: response.status, data: await response.json() };
    })),
  };
}

async function provision(origin, grant, name, role) {
  const cookie = await register(origin, name);
  const { data: { id } } = await request(origin, 'me', { cookie });
  await grant(role, id);
  return { cookie, id };
}

async function grocery(origin, grant) {
  const { get, post, race } = api(origin);
  const { cookie: manager } = await provision(origin, grant, 'grocery-manager', 'manager');
  const { cookie: cashier } = await provision(origin, grant, 'grocery-cashier', 'cashier');
  const product = { sku: 'TEST-BERRY', name: 'Blackberries', barcode: '12345678', priceCents: 499, reorderAt: 3 };
  await get('grocery', undefined, 401);
  await post('products', cashier, product, 403);
  await post('products', manager, product);
  await post('products', manager, { ...product, sku: 'WHL-BRN', name: 'Wholegrain Bread', barcode: null, department: 'Bakery' });
  const departmentOf = async (sku) => (await get('grocery', cashier)).products.find((entry) => entry.sku === sku).department;
  assert.equal(await departmentOf(product.sku), 'General');
  assert.equal(await departmentOf('WHL-BRN'), 'Bakery');
  await post(`products/${product.sku}/department`, cashier, { department: 'Produce' }, 403);
  await post(`products/${product.sku}/department`, manager, { department: ' ' }, 400);
  await post(`products/${product.sku}/department`, manager, { department: ' Produce ' }, 200);
  assert.equal(await departmentOf(product.sku), 'Produce');
  const receiptLot = (code, expiresOn, units) => post('lots', manager, { sku: product.sku, code, expiresOn, units });
  const expired = await receiptLot('EXPIRED', '2000-01-01', 20);
  await receiptLot('FIRST', '2090-01-01', 2);
  await receiptLot('SECOND', '2091-01-01', 4);
  const purchase = { key: crypto.randomUUID(), lines: [{ sku: product.sku, quantity: 3 }] };
  const first = await post('checkout', cashier, purchase);
  assert.equal(Number(first.totalCents), 1497);
  assert.equal((await post('checkout', cashier, purchase, 200)).id, first.id);
  await post('checkout', cashier, { ...purchase, lines: [{ sku: product.sku, quantity: 1 }] }, 409);
  const { lots, movements } = await get('grocery', manager);
  assert.deepEqual(movements.filter(({ kind }) => kind === 'sale').map(({ code, units }) => [code, units]), [['SECOND',1],['FIRST',2]]);
  assert.equal(lots.find(({ id }) => id === expired.id).remaining, 20);
  const mixed = { key: crypto.randomUUID(), lines: [{ sku: product.sku, quantity: 1 }, { sku: 'WHL-BRN', quantity: 1 }] };
  await post('checkout', cashier, mixed, 409);
  assert.equal(Number((await get('grocery', manager)).products.find(({ sku }) => sku === product.sku).available), 3);
  const attempts = await race('checkout', [1,2].map(() => [cashier, { key: crypto.randomUUID(), lines: [{ sku: product.sku, quantity: 3 }] }]));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201,409]);
  await post(`lots/${expired.id}/discard`, cashier, {}, 403);
  await post(`lots/${expired.id}/discard`, manager, {}, 200);
  await post(`lots/${expired.id}/discard`, manager, {}, 409);
  const afterCheckout = await get('grocery', manager);
  assert.equal(afterCheckout.sales.length, 2);
  assert.deepEqual(afterCheckout.sales.find(({ id }) => id === first.id).allocations.map(({ code, units }) => [code,units]), [['FIRST',2],['SECOND',1]]);
  assert.equal(afterCheckout.lots.length, 0);
  assert.equal((await get('grocery', cashier)).movements.length, 0);
  const { groceryPurchasing } = await import('./grocery-purchasing-harness.mjs');
  const verifyPurchasing = await groceryPurchasing({ get, post, race }, manager, cashier);
  const snapshot = await get('grocery', manager);
  return { cookie: manager, demo: 'Stock position', verify: async () => {
    assert.deepEqual(await get('grocery', manager), snapshot);
    await verifyPurchasing();
  }, verifyDemo: async () => {
    assert.equal((await get('grocery', manager)).products.filter(({ sku }) => sku === 'GRK-YOG').length, 1);
    const { suppliers, orders } = await get('purchasing', manager);
    assert.equal(suppliers.filter(({ code }) => code === 'DEMO-FARMS').length, 1);
    assert.equal(orders.find(({ supplierCode }) => supplierCode === 'DEMO-FARMS').lines[0].orderedUnits, 24);
  } };
}

async function retail(origin, grant) {
  const { get, post, race } = api(origin);
  const { cookie: merchant } = await provision(origin, grant, 'retail-merchant', 'merchant');
  const { cookie: shopper } = await provision(origin, grant, 'retail-shopper', 'shopper');
  const { cookie: other } = await provision(origin, grant, 'retail-other', 'shopper');
  const fixture = { sku: 'TEST-BAG', name: 'Travel Bag', category: 'Carry', description: 'Weekender', priceCents: 5800 };
  await post('products', shopper, fixture, 403);
  await post('products', merchant, fixture);
  await post('products/TEST-BAG/restock', merchant, { quantity: 2 }, 200);
  const basket = { key: crypto.randomUUID(), delivery: 'Synthetic workroom', lines: [{ sku: fixture.sku, quantity: 2 }] };
  const raceResult = await race('orders', [[shopper,basket],[other,basket]]);
  assert.deepEqual(raceResult.map(({ status }) => status).sort(), [201,409]);
  const winner = raceResult.find(({ status }) => status === 201);
  const loser = raceResult.find(({ status }) => status === 409);
  const id = winner.data.id;
  assert.equal(Number(winner.data.totalCents), 11600);
  assert.equal((await post('orders', winner.cookie, basket, 200)).id, id);
  await post('orders', winner.cookie, { ...basket, delivery: 'Different delivery' }, 409);
  assert.deepEqual((await get('store', loser.cookie)).orders, []);
  await post(`orders/${id}/transition`, loser.cookie, { status: 'cancelled' }, 404);
  await post(`orders/${id}/transition`, winner.cookie, { status: 'packed' }, 403);
  assert.equal((await get('store', merchant)).products[0].reserved, 2);
  const cancel = await race(`orders/${id}/transition`, [[winner.cookie,{ status: 'cancelled' }],[winner.cookie,{ status: 'cancelled' }]]);
  assert.deepEqual(cancel.map(({ status }) => status).sort(), [200,409]);
  assert.equal((await get('store', merchant)).products[0].stock, 2);
  const retry = await post('orders', loser.cookie, basket);
  await post(`orders/${retry.id}/transition`, merchant, { status: 'shipped', tracking: 'CARRIER-001' }, 409);
  await post(`orders/${retry.id}/transition`, merchant, { status: 'packed' }, 200);
  await post(`orders/${retry.id}/transition`, loser.cookie, { status: 'cancelled' }, 409);
  await post(`orders/${retry.id}/transition`, merchant, { status: 'shipped', tracking: 'CARRIER-001' }, 200);
  const snapshot = await get('store', merchant);
  assert.equal(snapshot.products[0].reserved, 0);
  assert.equal(snapshot.products[0].stock, 0);
  assert.deepEqual(snapshot.orders.find((order) => order.id === retry.id).events.map(({ status }) => status), ['placed','packed','shipped']);
  return { cookie: merchant, shopper, demo: 'Merchant fulfillment', verify: async () => assert.deepEqual(await get('store', merchant), snapshot),
    verifyDemo: async () => assert.equal((await get('store', merchant)).products.filter(({ sku }) => sku === 'CAN-TOTE').length, 1) };
}

async function employees(origin, grant) {
  const { get, post, race } = api(origin);
  const hr = await provision(origin, grant, 'people-hr', 'hr');
  const manager = await provision(origin, grant, 'people-manager', 'manager');
  const employee = await provision(origin, grant, 'people-employee', 'employee');
  const profile = { accountId: manager.id, department: 'Operations', title: 'Lead', managerId: null, startsOn: '2025-02-01', allowance: 20 };
  await post('employees', employee.cookie, profile, 403);
  await post('employees', hr.cookie, profile);
  await post('employees', hr.cookie, { ...profile, accountId: hr.id, department: 'People' });
  const { workDate } = await get('workspace', employee.cookie);
  const checkIn = { action: 'check-in', workDate };
  const checkOut = { action: 'check-out', workDate };
  await post('attendance', employee.cookie, checkIn, 403);
  await post('employees', hr.cookie, { ...profile, accountId: employee.id, title: 'Analyst', managerId: manager.id, allowance: 7 });
  await post('attendance', employee.cookie, { ...checkIn, employeeId: hr.id }, 400);
  await post('attendance', employee.cookie, { ...checkIn, workDate: '2025-02-01' }, 409);
  const checkIns = await race('attendance', [[employee.cookie, checkIn], [employee.cookie, checkIn]]);
  assert.deepEqual(checkIns.map(({ status }) => status).sort(), [200, 409]);
  await post('attendance', hr.cookie, checkIn, 200);
  await post('attendance', manager.cookie, checkOut, 409);
  assert.deepEqual((await get('workspace', employee.cookie)).attendance.map(({ employeeId }) => employeeId), [employee.id]);
  assert.deepEqual((await get('workspace', manager.cookie)).attendance.map(({ employeeId }) => employeeId), [employee.id]);
  assert.deepEqual(new Set((await get('workspace', hr.cookie)).attendance.map(({ employeeId }) => employeeId)), new Set([employee.id, hr.id]));
  await post('attendance', employee.cookie, { ...checkOut, workDate: '2025-02-01' }, 409);
  await post('attendance', employee.cookie, checkOut, 200);
  await post('attendance', employee.cookie, checkOut, 409);
  const [shift] = (await get('workspace', employee.cookie)).attendance;
  assert.equal(shift.workDate, workDate);
  assert.ok(shift.checkedOutAt && shift.checkedOutAt >= shift.checkedInAt);
  const request = { startsOn: '2027-02-05', endsOn: '2027-02-09' };
  const first = await post('leave', employee.cookie, request);
  assert.equal(first.units, 3);
  await post('leave', employee.cookie, { startsOn: '2027-02-09', endsOn: '2027-02-10' }, 409);
  const next = await post('leave', employee.cookie, { startsOn: '2027-02-15', endsOn: '2027-02-19' });
  const own = await post('leave', manager.cookie, { startsOn: '2027-01-11', endsOn: '2027-01-11' });
  const privateLeave = await post('leave', hr.cookie, { startsOn: '2027-01-11', endsOn: '2027-01-11' });
  const change = { decision: 'approved', note: 'Coverage confirmed.' };
  await post(`leave/${own.id}/decide`, manager.cookie, change, 404);
  await post(`leave/${privateLeave.id}/decide`, manager.cookie, change, 404);
  await post(`leave/${first.id}/decide`, employee.cookie, change, 403);
  const view = await get('workspace', employee.cookie);
  assert.deepEqual(view.leave.map(({ id }) => id).sort(), [first.id,next.id].sort());
  assert.equal(view.directory.find(({ id }) => id === manager.id).balance, null);
  assert.equal(view.accounts.length, 0);
  const attempts = await race(`leave/${first.id}/decide`, [[manager.cookie,change],[hr.cookie,change]]);
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200,409]);
  await post(`leave/${next.id}/decide`, manager.cookie, change, 409);
  await post(`leave/${next.id}/withdraw`, employee.cookie, {}, 200);
  const snapshot = await get('workspace', employee.cookie);
  assert.equal(snapshot.directory.find(({ id }) => id === employee.id).balance, 4);
  assert.deepEqual(snapshot.journal.map(({ units }) => units), [-3,7]);
  return { cookie: hr.cookie, demo: 'People overview', verify: async () => assert.deepEqual(await get('workspace', employee.cookie), snapshot),
    verifyDemo: async () => assert.equal((await get('workspace', hr.cookie)).directory.filter(({ id }) => id === 'demo-maya').length, 1) };
}

export const proChecks = { grocery, retail, employees };
