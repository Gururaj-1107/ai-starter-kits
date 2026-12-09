import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkApprovalPersistence, checkApprovalWorkflow } from './approval-harness.mjs';
import { availablePort, newSecret, waitForTracker } from './tracker-harness.mjs';

test('approval roles, final decisions, and requester data survive a restart', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'approval-check-'));
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATABASE_PATH: join(directory, 'test.sqlite'),
    BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: newSecret() };
  let child;
  async function start() {
    child = spawn(process.execPath, ['approvals/server.mjs'], { env });
    let stderr = '';
    child.stderr.on('data', (data) => { stderr += data; });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null, stderr));
    assert.equal((await fetch(origin)).status, 200, 'Build the starter before testing.');
  }
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  const grant = (id) => execFileSync(process.execPath, ['approvals/grant-reviewer.mjs', id], { env, encoding: 'utf8', stdio: 'pipe' });
  t.after(async () => { await stop(); await rm(directory, { recursive: true, force: true }); });
  await start();
  assert.throws(() => grant('unregistered-account'), /No registered user/);
  const result = await checkApprovalWorkflow(origin, grant);
  await stop();
  await start();
  await checkApprovalPersistence(origin, result);
});
