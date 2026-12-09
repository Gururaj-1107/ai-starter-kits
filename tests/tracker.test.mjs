import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { availablePort, checkAccountIsolation, newSecret, request, waitForTracker } from './tracker-harness.mjs';

async function fixture(t, mode) {
  const directory = await mkdtemp(join(tmpdir(), 'tracker-test-'));
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const secret = newSecret();
  let child;
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  async function start() {
    child = spawn(process.execPath, ['tracker/server.mjs'], {
      env: {
        ...process.env,
        TRACKER_MODE: mode,
        HOST: '127.0.0.1',
        PORT: String(port),
        DATABASE_PATH: join(directory, 'tracker.sqlite'),
        BETTER_AUTH_URL: origin,
        BETTER_AUTH_SECRET: secret,
      },
    });
    let errors = '';
    child.stderr.on('data', (data) => { errors += data; });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null, errors));
  }
  t.after(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });
  await start();
  return { origin, restart: async () => { await stop(); await start(); } };
}

test('local tracker serves the built UI and persists CRUD across restarts', async (t) => {
  const { origin, restart } = await fixture(t, 'local');
  const ui = await fetch(origin);
  assert.equal(ui.status, 200);
  assert.match(await ui.text(), /<title>Task Tracker<\/title>/);
  const untrustedHostStatus = await new Promise((resolve, reject) => {
    get(`${origin}/api/tasks`, { headers: { Host: 'example.com' } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(untrustedHostStatus, 403);
  await request(origin, 'tasks', { method: 'POST', body: { title: ' ' }, status: 400 });
  await request(origin, 'tasks', { method: 'POST', body: { title: 'Foreign' }, status: 403, from: 'https://example.com' });
  const { data: created } = await request(origin, 'tasks', { method: 'POST', body: { title: 'First' }, status: 201 });
  const { data: updated } = await request(origin, `tasks/${created.id}`, {
    method: 'PATCH', body: { title: 'Updated', completed: true },
  });
  assert.deepEqual(updated, { id: created.id, title: 'Updated', completed: true });
  await restart();
  assert.deepEqual((await request(origin, 'tasks')).data, [updated]);
  await request(origin, `tasks/${created.id}`, { method: 'DELETE', status: 204 });
  assert.deepEqual((await request(origin, 'tasks')).data, []);
});

test('Better Auth isolates two accounts and persists sessions and tasks', async (t) => {
  const { origin, restart } = await fixture(t, 'authenticated');
  const { owner, task } = await checkAccountIsolation(origin);
  await restart();
  assert.deepEqual((await request(origin, 'tasks', { cookie: owner })).data, [task]);
});
