import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { availablePort, checkAccountIsolation, newSecret, request, waitForTracker } from './tracker-harness.mjs';

test('Compose re-creates the authenticated tracker without losing volume data', async (t) => {
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const project = `tracker-phase1-${randomBytes(5).toString('hex')}`;
  const env = { ...process.env, TRACKER_HOST_PORT: String(port), BETTER_AUTH_SECRET: newSecret() };
  const compose = (...args) => execFileSync('docker', ['compose', '-p', project, ...args], {
    encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
  t.after(() => compose('down', '--volumes'));

  compose('up', '--build', '--detach');
  await waitForTracker(origin);
  const originalContainer = compose('ps', '-q', 'tracker');
  assert.ok(originalContainer);
  const { owner, task } = await checkAccountIsolation(origin);
  compose('down');
  compose('up', '--no-build', '--detach');
  await waitForTracker(origin);
  const newContainer = compose('ps', '-q', 'tracker');
  assert.ok(newContainer);
  assert.notEqual(newContainer, originalContainer);
  assert.deepEqual((await request(origin, 'tasks', { cookie: owner })).data, [task]);
});
