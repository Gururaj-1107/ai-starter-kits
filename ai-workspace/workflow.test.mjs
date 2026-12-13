import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request, availablePort, waitForTracker } from './tracker-harness.mjs';
import { generate } from '../ai-workspace/server.mjs';
import project from '../project.json' with { type: 'json' };

const kind = project.template.split('@')[0];
const { sample, bad, query, check } = await import('../' + kind + '/checks.mjs');
test('Core workflow', check);
test('Local model receives a bounded request and returns text', async () => {
  process.env.OLLAMA_MODEL = 'local-fixture';
  try {
    const reply = await generate('Test', query, async (url, request) => {
      assert.equal(url, 'http://127.0.0.1:11434/api/chat');
      const body = JSON.parse(request.body);
      assert.equal(body.model, 'local-fixture');
      assert.deepEqual(JSON.parse(body.messages[1].content), query);
      return Response.json({ message: { content: 'Fixture reply' } });
    });
    assert.equal(reply, 'Fixture reply');
    await assert.rejects(generate('Test', query, async () => Response.error()));
  } finally {
    delete process.env.OLLAMA_MODEL;
  }
});
test('Save, validate, reject stale edits, restart and delete', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), kind + '-test-'));
  const port = await availablePort();
  const origin = 'http://127.0.0.1:' + port;
  let child;
  async function start() {
    child = spawn(process.execPath, [kind + '/server.mjs'], {
      env: { ...process.env, PORT: String(port), DATABASE_PATH: join(dir, 'test.db'), OLLAMA_MODEL: '' },
    });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null));
  }
  async function stop() {
    if (child?.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  t.after(async () => {
    await stop();
    await rm(dir, { recursive: true, force: true, maxRetries: 4 });
  });
  await start();
  const call = async (method, body, status = 200) =>
    (await request(origin, 'records', { method, body, status })).data;
  await request(origin, 'records', {
    method: 'POST',
    body: sample,
    from: 'http://example.invalid',
    status: 403,
  });
  await request(origin, 'assist', { method: 'POST', body: query, status: 503 });
  await call('POST', bad, 400);
  const row = await call('POST', sample);
  assert.deepEqual(row.payload, sample);
  const updated = await call('PUT', row);
  assert.equal(updated.revision, 2);
  await call('PUT', row, 409);
  await stop();
  await start();
  assert.deepEqual((await call('GET')).rows, [updated]);
  await call('DELETE', { id: row.id, revision: 1 }, 409);
  await call('DELETE', { id: row.id, revision: 2 });
  assert.deepEqual((await call('GET')).rows, []);
});
