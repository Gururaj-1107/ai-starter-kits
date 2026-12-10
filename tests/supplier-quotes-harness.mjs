import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

const endpoint = 'purchase-requests';
const demoTitle = 'Workshop safety kits';

export async function verifySupplierQuotes(origin, grant) {
  const owner = await register(origin, 'quotes-owner');
  const other = await register(origin, 'quotes-other');
  const reviewer = await register(origin, 'quotes-reviewer');
  const post = (path, cookie, body, status = 201) => request(origin, path, { method: 'POST', cookie, body, status });
  const get = (path, cookie, status = 200) => request(origin, path, { cookie, status });
  const role = async (name, cookie) => grant(name, (await get('me', cookie)).data.id);
  const purchase = { title: 'Youth maker lab supplies', description: 'Stock the autumn workshop.', currency: 'USD' };

  await get(endpoint, undefined, 401);
  await get(endpoint, owner, 403);
  await role('requester', owner);
  await role('requester', other);
  await role('reviewer', reviewer);
  await post(endpoint, reviewer, purchase, 403);
  await post(endpoint, owner, { ...purchase, currency: 'INVALID' }, 400);
  const { data: own } = await post(endpoint, owner, purchase);
  const { data: foreign } = await post(endpoint, other, { ...purchase, title: 'Private ventilation purchase' });
  const path = `${endpoint}/${own.id}`;
  const foreignPath = `${endpoint}/${foreign.id}`;
  const quote = { supplier: 'Harbor Supply', amountCents: 46500, leadDays: 8, notes: 'Shipping included' };
  assert.deepEqual((await get(endpoint, owner)).data.map(({ id }) => id), [own.id]);
  assert.deepEqual((await get(endpoint, reviewer)).data.map(({ id }) => id).sort(), [own.id, foreign.id].sort());
  await get(foreignPath, owner, 404);
  await post(`${foreignPath}/quotes`, owner, quote, 404);
  await post(`${path}/quotes`, reviewer, quote, 403);
  await post(`${path}/quotes`, owner, { ...quote, amountCents: 4.5 }, 400);
  const { data: outside } = await post(`${foreignPath}/quotes`, other, quote);
  const { data: first } = await post(`${path}/quotes`, owner, quote);
  const { data: second } = await post(`${path}/quotes`, owner, { ...quote, supplier: 'Fern Wholesale', amountCents: 52000, leadDays: 3 });
  const selection = { quoteId: first.id, rationale: 'Lowest price with delivery before the workshop.' };
  await post(`${path}/selection`, other, selection, 404);
  await post(`${path}/selection`, reviewer, selection, 403);
  await post(`${path}/selection`, owner, { ...selection, rationale: ' ' }, 400);
  await post(`${path}/selection`, owner, { ...selection, quoteId: outside.id }, 422);
  const attempts = await Promise.all([selection, { quoteId: second.id, rationale: 'Fastest delivery for an earlier workshop.' }].map(async (body) => {
    const response = await fetch(`${origin}/api/${path}/selection`, { method: 'POST', headers: {
      Origin: origin, Cookie: owner, 'Content-Type': 'application/json',
    }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json(), body };
  }));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
  const winner = attempts.find(({ status }) => status === 200);
  assert.equal(winner.data.selectedQuoteId, winner.body.quoteId);
  assert.equal(winner.data.rationale, winner.body.rationale);
  await post(`${path}/selection`, owner, winner.body, 409);
  await post(`${path}/quotes`, owner, quote, 409);
  const { data: comparison } = await get(path, reviewer);
  assert.deepEqual(comparison.quotes, [first, second]);
  assert.equal(comparison.selectedQuoteId, winner.body.quoteId);
  return {
    cookie: reviewer, owner, demoTitle, requestId: own.id, foreignQuoteId: outside.id,
    verify: async () => assert.deepEqual((await get(path, reviewer)).data, comparison),
    verifyDemo: async () => {
      const demos = (await get(endpoint, reviewer)).data.filter(({ title }) => title === demoTitle);
      assert.equal(demos.length, 1);
      const { data: demo } = await get(`${endpoint}/${demos[0].id}`, reviewer);
      assert.equal(demo.quotes.length, 3);
      assert.equal(demo.quotes.find(({ id }) => id === demo.selectedQuoteId)?.supplier, 'Birch Supply Co.');
      assert.match(demo.rationale, /deliver before training/);
      await get(`${endpoint}/${demo.id}`, owner, 404);
    },
  };
}
