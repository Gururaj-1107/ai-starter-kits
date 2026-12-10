import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyTranslationReview(origin, grant) {
  const author = await register(origin, 'translation-author');
  const colleague = await register(origin, 'translation-colleague');
  const reviewer = await register(origin, 'translation-reviewer');
  const accountId = async (cookie) => (await request(origin, 'me', { cookie })).data.id;
  const get = (cookie, status = 200) => request(origin, 'translations', { cookie, status });
  const post = (path, cookie, body, status = 201) => request(origin, path, { method: 'POST', cookie, body, status });
  const draft = { title: 'Public studio directions', locale: 'fr', source: 'Use the courtyard entrance.', draft: 'Entrez par la cour.' };
  await get(undefined, 401);
  await get(author, 403);
  await grant('contributor', await accountId(author));
  await grant('contributor', await accountId(colleague));
  await grant('reviewer', await accountId(reviewer));
  await post('translations', reviewer, draft, 403);
  await post('translations', author, { ...draft, locale: 'unknown' }, 400);
  const { data: created } = await post('translations', author, draft);
  assert.equal(created.revision, 1);
  assert.deepEqual((await get(colleague)).data, []);
  const endpoint = `translations/${created.id}`;
  const requested = { revision: 1, outcome: 'changes_requested', note: 'Use the formal wording from the style guide.' };
  await post(`${endpoint}/review`, author, requested, 403);
  await grant('reviewer', await accountId(author));
  await post(`${endpoint}/review`, author, requested, 409);
  await grant('contributor', await accountId(author));
  await post(`${endpoint}/review`, reviewer, requested, 200);
  const edit = { revision: 1, draft: 'Veuillez utiliser l’entrée côté cour.' };
  await post(`${endpoint}/revise`, colleague, edit, 409);
  const { data: revised } = await post(`${endpoint}/revise`, author, edit, 200);
  assert.equal(revised.revision, 2);
  assert.equal(revised.status, 'pending');
  await post(`${endpoint}/review`, reviewer, requested, 409);
  await grant('reviewer', await accountId(colleague));
  const attempts = await Promise.all([reviewer, colleague].map(async (cookie) => {
    const response = await fetch(`${origin}/api/${endpoint}/review`, { method: 'POST', headers: {
      Origin: origin, Cookie: cookie, 'Content-Type': 'application/json',
    }, body: JSON.stringify({ revision: 2, outcome: 'approved', note: 'Matches the approved wording.' }) });
    return { status: response.status, data: await response.json() };
  }));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
  const { data: translations } = await get(author);
  const [record] = translations;
  assert.equal(record.status, 'approved');
  assert.equal(record.draft, edit.draft);
  assert.deepEqual(record.reviews, [
    { revision: 2, outcome: 'approved', note: 'Matches the approved wording.' },
    requested,
  ]);
  const demo = 'Library pickup reminder';
  return {
    cookie: reviewer, demo,
    verify: async () => assert.deepEqual((await get(author)).data, translations),
    verifyDemo: async () => {
      const { data } = await get(reviewer);
      assert.equal(data.filter(({ title }) => title === demo).length, 1);
      assert.equal(data.find(({ title }) => title === 'Museum hours notice')?.reviews.length, 1);
    },
  };
}
