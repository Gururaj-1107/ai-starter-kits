import assert from 'node:assert/strict';
import { request } from './tracker-harness.mjs';

export async function verifyResumeLocal(kind, origin, restart) {
  const get = async (route) => (await request(origin, route)).data;
  const send = async (route, body, status = 200, method = 'POST') => (await request(origin, route, { method, body, status })).data;
  if (kind === 'accessibility-remediation') {
    const finding = (title) => send('findings', { title, location: 'Homepage', severity: 'high' }, 201);
    const original = await finding('Missing name');
    const duplicate = await finding('Same missing name');
    const other = await finding('Other finding');
    await send(`findings/${duplicate.id}/duplicate`, { target: original.id });
    await send(`findings/${original.id}/duplicate`, { target: other.id }, 409);
    await send(`findings/${duplicate.id}/verify`, { notes: 'Keyboard checked' }, 409);
    await send(`findings/${original.id}/verify`, { notes: '' }, 400);
    await send(`findings/${original.id}/verify`, { notes: 'Keyboard checked' });
    await restart();
    const rows = await get('findings');
    assert.equal(rows.find(({ id }) => id === original.id).verification, 'Keyboard checked');
    assert.equal(rows.find(({ id }) => id === duplicate.id).duplicateOf, original.id);
  } else if (kind === 'field-inspection') {
    const draft = await send('checklists', { title: 'Entry', items: ['Gate', 'Signs'] }, 201);
    const report = await send('reports', { site: 'North', checklistId: draft.id }, 201);
    const update = (completed, finalize, status = 200) => send(`reports/${report.id}`, { completed, finalize }, status, 'PUT');
    await update(['Gate'], false);
    await restart();
    assert.deepEqual((await get('workspace')).reports[0].completed, ['Gate']);
    await update(['Gate'], true, 400);
    await update(['Gate','Signs'], true);
    await send(`checklists/${draft.id}`, { title: 'Revised', items: ['New item'], version: 1 }, 200, 'PUT');
    await send(`checklists/${draft.id}`, { title: 'Stale', items: ['Other item'], version: 1 }, 409, 'PUT');
    await update([], false, 409);
    const { reports, checklists } = await get('workspace');
    assert.deepEqual(reports[0].items, ['Gate','Signs']);
    assert.equal(reports[0].version, 1);
    assert.ok(reports[0].finalizedAt);
    assert.equal(checklists[0].version, 2);
  } else {
    const csv = 'id,text\nrow-42,"Alpha, beta"\nrow-43,Other';
    await send('import', { csv });
    assert.equal((await send('import', { csv })).added, 0);
    await send('import', { csv: 'id,text\nrollback,First\nrow-42,Changed' }, 400);
    await send('queue/row-42', { state: 'labeled', label: '=CAT' }, 200, 'PATCH');
    await send('queue/row-43', { state: 'deferred' }, 200, 'PATCH');
    await restart();
    const rows = await get('queue');
    assert.equal(rows.length, 2);
    assert.equal(rows.find(({ id }) => id === 'row-43').state, 'deferred');
    const response = await fetch(`${origin}/api/export`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "\"id\",\"label\"\r\n\"row-42\",\"'=CAT\"\r\n");
  }
  for (let i = 0; i < 2; i++) await send('demo');
  if (kind === 'accessibility-remediation') assert.equal((await get('findings')).filter(({ id }) => id === -1).length, 1);
  if (kind === 'field-inspection') assert.equal((await get('workspace')).checklists.filter(({ id }) => id === -1).length, 1);
  if (kind === 'dataset-labeling') assert.equal((await get('queue')).filter(({ id }) => id.startsWith('sample-')).length, 2);
}
