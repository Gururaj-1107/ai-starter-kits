import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { availablePort, checkAccountIsolation, newSecret, request, waitForTracker } from './tracker-harness.mjs';

test('the generated starter preserves its prebuilt behavior', async (t) => {
  const project = JSON.parse(await readFile('project.json', 'utf8'));
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const directory = await mkdtemp(join(tmpdir(), 'starter-check-'));
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATABASE_PATH: join(directory, 'test.sqlite'),
    BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: newSecret() };
  for (const key of ['TRACKER_MODE', 'HELP_DESK_CHATBOT']) delete env[key];
  let child;

  async function start() {
    // Tests supply their own configuration and database instead of reading the user's .env.
    const args = pkg.scripts.start.split(' ').slice(2);
    child = spawn(process.execPath, args, { env });
    let stderr = '';
    child.stderr.on('data', (data) => { stderr += data; });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null, stderr));
    assert.equal((await fetch(origin)).status, 200, 'Build the starter with npm run build before testing.');
  }

  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }

  t.after(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });
  await start();

  if (project.capabilities.includes('task-crud')) {
    let owner;
    let task;
    if (project.capabilities.includes('account-sessions')) {
      ({ owner, task } = await checkAccountIsolation(origin));
    } else {
      ({ data: task } = await request(origin, 'tasks', { method: 'POST', status: 201, body: { title: 'Persistent task' } }));
    }
    const { data: updated } = await request(origin, `tasks/${task.id}`, {
      method: 'PATCH', cookie: owner, body: { title: 'Updated task', completed: true },
    });
    assert.deepEqual(updated, { id: task.id, title: 'Updated task', completed: true });
    await stop();
    await start();
    assert.deepEqual((await request(origin, 'tasks', { cookie: owner })).data, [updated]);
    if(project.features?.length)await (await import('../features/check.mjs')).checkBoard(origin,async()=>{await stop();await start();});
    await request(origin, `tasks/${task.id}`, { method: 'DELETE', cookie: owner, status: 204 });
    assert.deepEqual((await request(origin, 'tasks', { cookie: owner })).data, []);
    return;
  }

  assert.equal((await request(origin, 'articles')).data.length, 3);
  assert.equal((await request(origin, 'articles?q=password')).data[0].title, 'Reset your password');
  assert.deepEqual((await request(origin, 'articles?q=quasars')).data, []);
  if (project.capabilities.includes('article-answers')) {
    const { data: answer } = await request(origin, 'chat', { method: 'POST', body: { question: 'How do I reset my password?' } });
    assert.equal(answer.matched, true);
    assert.match(answer.answer, /campus email/);
    const { data: miss } = await request(origin, 'chat', { method: 'POST', body: { question: 'quasars' } });
    assert.equal(miss.matched, false);
  } else {
    await request(origin, 'chat', { method: 'POST', status: 404, body: { question: 'password' } });
  }
  await stop();
  await start();
  assert.equal((await request(origin, 'articles')).data.length, 3);
});
