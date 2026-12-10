import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyOperations(kind, origin, grant, setKnownTimes) {
  if (kind === 'plant-care') {
    const { verifyPlantCare } = await import('./plant-care-harness.mjs');
    return verifyPlantCare(origin, grant);
  }
  if (kind === 'supplier-quotes') {
    const { verifySupplierQuotes } = await import('./supplier-quotes-harness.mjs');
    return verifySupplierQuotes(origin, grant);
  }
  const admin = await register(origin, 'ops-admin');
  const member = await register(origin, 'ops-member');
  const profile = async (cookie) => (await request(origin, 'me', { cookie })).data;
  const endpoint = kind === 'inventory' ? 'inventory' : 'incidents';
  await request(origin, endpoint, { status: 401 });
  await request(origin, endpoint, { cookie: admin, status: 403 });
  await grant(kind === 'inventory' ? 'manager' : 'responder', (await profile(admin)).id);
  await grant(kind === 'inventory' ? 'operator' : 'observer', (await profile(member)).id);

  if (kind === 'inventory') {
    const post = (cookie, body, status = 201) => request(origin, 'movements', { method: 'POST', cookie, body, status });
    const base = { sku: 'KIT-01', from: null, to: 'MAIN', quantity: 10 };
    const receipt = { ...base, key: crypto.randomUUID() };
    const first = (await post(member, receipt)).data;
    assert.equal((await post(member, receipt, 200)).data.id, first.id);
    await post(member, { ...receipt, quantity: 5 }, 409);
    const move = { ...base, from: 'MAIN', to: 'FIELD', quantity: 4, key: crypto.randomUUID() };
    await post(member, move, 403);
    await post(admin, move);
    const attempts = await Promise.all(Array.from({ length: 2 }, async () => {
      const result = await fetch(`${origin}/api/movements`, { method: 'POST', headers: { Origin: origin, Cookie: member, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...base, from: 'MAIN', to: null, quantity: 5, key: crypto.randomUUID() }) });
      await result.text();
      return result.status;
    }));
    assert.deepEqual(attempts.sort(), [201, 409]);
    await post(admin, { ...move, quantity: 9, key: crypto.randomUUID() }, 409);
    const { data } = await request(origin, 'inventory', { cookie: admin });
    assert.deepEqual(data.stock, [{ sku: 'KIT-01', location: 'FIELD', quantity: 4 }, { sku: 'KIT-01', location: 'MAIN', quantity: 1 }]);
    assert.equal(data.history.length, 3);
    return { cookie: admin, verify: async () => assert.deepEqual((await request(origin, 'inventory', { cookie: admin })).data, data) };
  }

  const body = { severity: 2, title: 'Demo service outage' };
  await request(origin, 'incidents', { cookie: member, method: 'POST', body, status: 403 });
  const { data: incident } = await request(origin, 'incidents', { cookie: admin, method: 'POST', body, status: 201 });
  const route = `incidents/${incident.id}`;
  const update = (cookie, status, expected = 200) => request(origin, `${route}/transition`, {
    cookie, method: 'POST', body: { status, note: 'Responder update' }, status: expected,
  });
  await update(member, 'mitigating', 403);
  await update(admin, 'resolved', 409);
  const races = await Promise.all(Array.from({ length: 2 }, async () => {
    const response = await fetch(`${origin}/api/${route}/transition`, { method: 'POST', headers: { Origin: origin, Cookie: admin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'mitigating', note: 'Acknowledge outage' }) });
    await response.text(); return response.status;
  }));
  assert.deepEqual(races.sort(), [200, 409]);
  await update(admin, 'resolved');
  await setKnownTimes(incident.id);
  const { data: timeline } = await request(origin, `${route}/events`, { cookie: member });
  assert.deepEqual(timeline.map(({ kind }) => kind), ['resolved', 'mitigating', 'opened']);
  assert.deepEqual((await request(origin, 'metrics', { cookie: member })).data, {
    open: 0, meanAcknowledgeSeconds: 60, meanResolveSeconds: 180,
  });
  return { cookie: admin, incident: incident.title,
    verify: async () => assert.deepEqual((await request(origin, `${route}/events`, { cookie: member })).data, timeline) };
}
