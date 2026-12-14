import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { availablePort, request, waitForTracker } from './tracker-harness.mjs';

test('local workflow validates input and preserves reviewed data after restart', async (t) => {
  const { template, features } = JSON.parse(await readFile('project.json', 'utf8'));
  const kind = template.split('@')[0];
  const directory = await mkdtemp(join(tmpdir(), 'starter-local-'));
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  let child;
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  t.after(async () => { await stop(); await rm(directory, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, [`${kind}/server.mjs`], {
      env: { ...process.env, PORT: String(port), DATABASE_PATH: join(directory, 'data.sqlite') },
    });
    let errors = '';
    child.stderr.on('data', (data) => { errors += data; });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null, errors));
  }
  await start();
  if (kind === 'study-planner') {
    const date = '2030-01-07';
    const url = `plan?week=${date}`;
    await request(origin, 'plan?week=2030-01-08', { status: 400 });
    const { data: { id } } = await request(origin, 'assignments', { method: 'POST', status: 201, body: { title: 'Read notes', dueOn: '2030-01-10' } });
    const body = { assignmentId: id, onDate: date, minutes: 45 };
    const { data: first } = await request(origin, 'sessions', { method: 'POST', status: 201, body });
    await request(origin, 'sessions', { method: 'POST', status: 201, body: { ...body, onDate: '2030-01-09', minutes: 30 } });
    await request(origin, 'sessions', { method: 'POST', status: 400, body: { ...body, onDate: '2030-01-11' } });
    await request(origin, `sessions/${first.id}`, { method: 'PATCH', body: { completed: true } });
    await stop(); await start();
    const { data } = await request(origin, url);
    assert.equal(data.planned, 75);
    assert.equal(data.completed, 45);
    assert.equal((await request(origin, 'plan?week=2030-01-14')).data.planned, 0);
    for (let i = 0; i < 2; i++) await request(origin, 'demo', { method: 'POST' });
    assert.equal((await request(origin, url)).data.assignments.filter(({ title }) => title === 'Practice statistics').length, 1);
  } else if (kind === 'csv-review') {
    assert.equal(kind, 'csv-review');
    const { data } = await request(origin, 'dataset', { method: 'PUT', body: { csv: 'Name,Team\r\n"Ray, Jr.",Design\r\n"Ray, Jr.",Design\r\nLee,\r\n' } });
    assert.deepEqual(data.rows.map(({ duplicate, missing }) => [duplicate, missing]), [[true, false], [true, false], [false, true]]);
    for (const csv of ['Name,Team\n"Unfinished,Team', 'Name,name\nA,B', 'A,B\n' + '1,2\n'.repeat(501)]) {
      await request(origin, 'dataset', { method: 'PUT', status: 400, body: { csv } });
    }
    await request(origin, 'export', { status: 409 });
    const { data: edited } = await request(origin, 'rows/1', { method: 'PATCH', body: { cells: null, revision: data.revision } });
    await request(origin, 'rows/1', { method: 'PATCH', status: 409, body: { cells: null, revision: data.revision } });
    await request(origin, 'rows/1', { method: 'PATCH', body: { cells: ['Lee', '=1+1'], revision: edited.revision } });
    await stop(); await start();
    const result = await fetch(`${origin}/api/export`);
    assert.equal(result.status, 200);
    assert.equal(await result.text(), '"Name","Team"\r\n"Ray, Jr.","Design"\r\n"Lee","\'=1+1"\r\n');
  } else {
    const restart = async () => { await stop(); await start(); };
    if (['accessibility-remediation', 'field-inspection', 'dataset-labeling'].includes(kind)) {
      await (await import('./resume-local-harness.mjs')).verifyResumeLocal(kind, origin, restart);
    } else if (['joblog','examprep','assets','career','experiment-tracker','roadmap','practice','construction','subscription-planner','hackathon-team', 'incident-status', 'recipe-scaling','public-changelog'].includes(kind)) {
      await (await import('./delivery-local-harness.mjs')).verifyDeliveryLocal(kind, origin, restart);
    } else await (await import('./discovery-local-harness.mjs')).discoveryLocal[kind](origin, restart);
  }
  if(features?.length) await (await import('../features/check.mjs')).verifyFeatures(origin,features,async()=>{await stop();await start();},kind);
});
