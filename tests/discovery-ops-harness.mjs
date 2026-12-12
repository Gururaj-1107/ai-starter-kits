import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyDiscoveryOps(kind, origin, grant) {
  const admin = await register(origin, 'discovery-admin');
  const member = await register(origin, 'discovery-member');
  const another = await register(origin, 'discovery-another');
  const { data: { id } } = await request(origin, 'me', { cookie: admin });
  await grant(kind === 'classroom-quiz' ? 'teacher' : 'publisher', id);
  const get = async (route, cookie, status = 200) => (await request(origin, route, { cookie, status })).data;
  const post = async (route, cookie, body, status = 200) => (await request(origin, route, { method: 'POST', cookie, status, body })).data;
  if (kind === 'classroom-quiz') {
    const draft = { title: 'Test quiz', questions: [{ text: 'Which is even?', options: ['One','Two','Three'], answer: 1 },
      { text: 'Which is largest?', options: ['Five','Ten','One'], answer: 1 }] };
    await post('quizzes', member, draft, 403);
    const saved = await post('quizzes', admin, draft, 201);
    const find = async (cookie) => (await get('quizzes', cookie)).find((quiz) => quiz.id === saved.id);
    assert.equal(await find(member), undefined);
    await post(`quizzes/${saved.id}/publish`, admin, {});
    assert.equal(Object.hasOwn((await find(member)).questions[0], 'answer'), false);
    await post(`quizzes/${saved.id}/attempt`, member, { answers: [1] }, 400);
    const scores = await Promise.all([0, 1].map(() => fetch(`${origin}/api/quizzes/${saved.id}/attempt`, {
      method: 'POST', headers: { origin, cookie: member, 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: [1,0] }),
    })));
    assert.deepEqual(scores.map(({ status }) => status).sort(), [201,409]);
    return { cookie: member, verify: async () => {
      assert.equal((await find(member)).score, 1);
      assert.equal((await find(member)).total, 2);
      assert.equal((await find(another)).score, null);
    }, verifyDemo: async () => assert.equal((await get('quizzes', member)).filter(({ title }) => title === 'Sample number patterns').length, 1) };
  }
  const draft = { title: 'Revision one', slug: 'test-article', body: 'Public after approval' };
  const article = await post('articles', member, draft, 201);
  const publicPath = `public/articles/${draft.slug}`;
  const transition = (action, cookie, status = 200, revision = 1) => post(`articles/${article.id}/transition`, cookie, { action, revision }, status);
  await get(publicPath, undefined, 404);
  assert.deepEqual(await get('articles', another), []);
  assert.deepEqual(await get('articles', admin), []);
  await transition('publish', admin, 409);
  await transition('submit', member);
  await transition('approve', member, 403);
  await transition('approve', admin);
  await transition('publish', admin);
  const patch = (cookie, status) => request(origin, `articles/${article.id}`, { method: 'PATCH', cookie, status,
    body: { title: 'Revision two', body: 'Unpublished private copy', revision: 1 } });
  await patch(another, 409);
  await patch(member, 200);
  await transition('submit', member, 409);
  const verify = async () => {
    assert.deepEqual(await get(publicPath), { slug: 'test-article', title: draft.title, body: draft.body, revision: 1 });
    assert.deepEqual(await get('articles', admin), []);
    assert.equal((await get('articles', member))[0].revision, 2);
    assert.equal((await get('articles', member))[0].state, 'draft');
  };
  await verify();
  return { cookie: member, verify, verifyDemo: async () =>
    assert.equal((await get('public/articles/sample-community-news')).title, 'Sample community news') };
}
