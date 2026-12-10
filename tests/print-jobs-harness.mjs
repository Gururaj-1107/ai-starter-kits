import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyPrintJobs(origin, grant) {
  const dispatcher = await register(origin, 'print-dispatcher');
  const operators = [await register(origin, 'print-operator-a'), await register(origin, 'print-operator-b')];
  const get = (cookie, status = 200) => request(origin, 'jobs', { cookie, status });
  const post = (path, cookie, body, status = 201) => request(origin, path, { method: 'POST', cookie, body, status });
  const accountId = async (cookie) => (await request(origin, 'me', { cookie })).data.id;
  const fixture = { title: 'Workshop posters', client: 'Open studio', quantity: 40, dueOn: '2027-02-12', instructions: 'A3 on matte paper.' };
  await get(undefined, 401);
  await get(dispatcher, 403);
  await grant('dispatcher', await accountId(dispatcher));
  for (const cookie of operators) await grant('operator', await accountId(cookie));
  await post('jobs', operators[0], fixture, 403);
  await post('jobs', dispatcher, { ...fixture, quantity: 0 }, 400);
  const { data: created } = await post('jobs', dispatcher, fixture);
  const endpoint = `jobs/${created.id}`;
  await post(`${endpoint}/collect`, dispatcher, {}, 409);
  await post(`${endpoint}/claim`, dispatcher, {}, 403);
  const attempts = await Promise.all(operators.map(async (cookie) => {
    const response = await fetch(`${origin}/api/${endpoint}/claim`, { method: 'POST', headers: { Origin: origin, Cookie: cookie } });
    return { status: response.status, data: await response.json(), cookie };
  }));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
  const winner = attempts.find(({ status }) => status === 200);
  const other = operators.find((cookie) => cookie !== winner.cookie);
  assert.equal(winner.data.assignedTo, await accountId(winner.cookie));
  await post(`${endpoint}/ready`, other, {}, 409);
  const { data: ready } = await post(`${endpoint}/ready`, winner.cookie, {}, 200);
  assert.equal(ready.status, 'ready');
  await post(`${endpoint}/collect`, winner.cookie, {}, 403);
  const { data: collected } = await post(`${endpoint}/collect`, dispatcher, {}, 200);
  assert.equal(collected.status, 'collected');
  await post(`${endpoint}/collect`, dispatcher, {}, 409);
  const demo = 'Spring gallery postcards';
  return {
    cookie: dispatcher, demo,
    verify: async () => assert.deepEqual((await get(dispatcher)).data, [collected]),
    verifyDemo: async () => {
      const { data } = await get(dispatcher);
      assert.equal(data.filter(({ title }) => title === demo).length, 1);
      assert.equal(data.find(({ title }) => title === 'Workshops program booklets')?.status, 'ready');
    },
  };
}
