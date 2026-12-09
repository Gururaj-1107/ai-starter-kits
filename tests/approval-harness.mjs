import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function checkApprovalWorkflow(origin, grant) {
  const submit = (cookie, title) => request(origin, 'requests', {
    cookie, method: 'POST', status: 201, body: { title, details: 'An internal approval request.' },
  });
  const decide = (cookie, id, status, expected = 200) => request(origin, `reviews/${id}`, {
    cookie, method: 'POST', status: expected, body: { status },
  });

  await request(origin, 'requests', { status: 401 });
  const requester = await register(origin, 'requester');
  const reviewer = await register(origin, 'reviewer');
  const alternate = await register(origin, 'alternate');
  const { data: requestItem } = await submit(requester, 'Laptop purchase');
  const { data: rejectionItem } = await submit(requester, 'Travel purchase');
  assert.deepEqual((await request(origin, 'requests', { cookie: reviewer })).data, []);
  await request(origin, 'reviews', { cookie: reviewer, status: 403 });
  await decide(reviewer, requestItem.id, 'approved', 403);
  await request(origin, 'requests', { cookie: requester, method: 'POST', status: 403,
    from: 'https://example.com', body: { title: 'Untrusted origin', details: 'Disallowed' } });
  await request(origin, 'requests', { cookie: requester, method: 'POST', status: 400,
    body: { title: '', details: 'Invalid' } });

  const reviewerId = (await request(origin, 'me', { cookie: reviewer })).data.id;
  await grant(reviewerId);
  await grant((await request(origin, 'me', { cookie: alternate })).data.id);
  assert.equal((await request(origin, 'me', { cookie: reviewer })).data.reviewer, true);
  const { data: self } = await submit(reviewer, 'Reviewer’s own request');
  const { data: pending } = await request(origin, 'reviews', { cookie: reviewer });
  assert.deepEqual(pending.map(({ id }) => id).sort(), [requestItem.id, rejectionItem.id].sort());
  await decide(reviewer, self.id, 'approved', 403);

  const competing = await Promise.all([['approved', reviewer], ['rejected', alternate]].map(async ([status, cookie]) => {
    const response = await fetch(`${origin}/api/reviews/${requestItem.id}`, {
      method: 'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    });
    return { status: response.status, data: await response.json() };
  }));
  assert.deepEqual(competing.map(({ status }) => status).sort(), [200, 409]);
  const decided = competing.find(({ status }) => status === 200).data;
  assert.ok(decided.decidedAt);
  await decide(reviewer, requestItem.id, 'approved', 409);
  const rejected = (await decide(reviewer, rejectionItem.id, 'rejected')).data;
  assert.equal(rejected.status, 'rejected');
  assert.ok(!(await request(origin, 'reviews', { cookie: reviewer })).data.some(({ id }) => id === requestItem.id));
  return { requester, reviewer, decided, rejected };
}

export async function checkApprovalPersistence(origin, { requester, reviewer, decided, rejected }) {
  const { data: mine } = await request(origin, 'requests', { cookie: requester });
  assert.deepEqual(mine.find(({ id }) => id === decided.id), decided);
  assert.deepEqual(mine.find(({ id }) => id === rejected.id), rejected);
  assert.equal((await request(origin, 'me', { cookie: reviewer })).data.reviewer, true);
}
