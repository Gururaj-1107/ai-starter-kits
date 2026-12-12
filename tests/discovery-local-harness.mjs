import assert from 'node:assert/strict';
import { request } from './tracker-harness.mjs';

export const discoveryLocal = {
  'reading-library': async (origin, restart) => {
    const paper = { title: 'Reading fixture', topic: 'UX', doi: 'https://doi.org/10.1234/TEST' };
    const { data: { id } } = await request(origin, 'papers', { method: 'POST', status: 201, body: paper });
    await request(origin, 'papers', { method: 'POST', status: 409, body: { ...paper, doi: '10.1234/test' } });
    await request(origin, `papers/${id}`, { method: 'PATCH', status: 400, body: { stage: 'annotated', notes: '' } });
    await request(origin, `papers/${id}`, { method: 'PATCH', body: { stage: 'annotated', notes: 'Check the sample.' } });
    await restart();
    assert.deepEqual((await request(origin, 'papers')).data, [
      { id, title: paper.title, topic: paper.topic, doi: '10.1234/test', stage: 'annotated', notes: 'Check the sample.' },
    ]);
    for (let i = 0; i < 2; i++) await request(origin, 'demo', { method: 'POST' });
    assert.equal((await request(origin, 'papers')).data.length, 2);
  },
  'budget-ledger': async (origin, restart) => {
    const entry = { label: 'Entry', category: 'Food', kind: 'expense', cents: 103, postedOn: '2030-02-25' };
    const post = (body, status = 201) => request(origin, 'entries', { method: 'POST', body, status });
    const { data: { id } } = await post(entry);
    await post({ ...entry, cents: 57 });
    await post({ ...entry, cents: 200, kind: 'income' });
    await post({ ...entry, cents: 1, postedOn: '2030-03-01' });
    await post({ ...entry, cents: 1.1 }, 400);
    await post({ ...entry, postedOn: '2030-02-30' }, 400);
    await restart();
    const result = (await request(origin, 'ledger?month=2030-02')).data;
    assert.deepEqual([result.income, result.expenses, result.net], [200, 160, 40]);
    assert.equal(result.rows.length, 3);
    assert.equal(result.totals.find((entry) => entry.kind === 'expense').cents, 160);
    await request(origin, `entries/${id}`, { method: 'DELETE' });
    assert.equal((await request(origin, 'ledger?month=2030-02')).data.expenses, 57);
    for (let i = 0; i < 2; i++) await request(origin, 'demo', { method: 'POST' });
  },
  'grant-tracker': async (origin, restart) => {
    const { data: { id } } = await request(origin, 'grants', { method: 'POST', status: 201, body: { title: 'Sample grant', dueOn: '2020-02-25' } });
    assert.equal((await request(origin, 'grants')).data[0].overdue, 1);
    const update = (status, documentReady, code = 200) => request(origin, `grants/${id}`, { method: 'PATCH', status: code, body: { status, documentReady } });
    await update('submitted', false, 409);
    await update('awarded', true, 409);
    await update('submitted', true);
    await update('awarded', true);
    await update('declined', true, 409);
    await restart();
    const saved = (await request(origin, 'grants')).data[0];
    assert.equal(saved.overdue, 0);
    assert.deepEqual(saved.history.map(({ status }) => status), ['draft', 'submitted', 'awarded']);
    for (let i = 0; i < 2; i++) await request(origin, 'demo', { method: 'POST' });
    assert.equal((await request(origin, 'grants')).data.length, 2);
  },
};
