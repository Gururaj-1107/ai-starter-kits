import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout } from 'node:timers/promises';

export const newSecret = () => randomBytes(32).toString('hex');

export async function availablePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

export async function waitForTracker(origin, assertRunning = () => {}) {
  for (let attempt = 0; attempt < 80; attempt++) {
    assertRunning();
    try {
      if ((await fetch(`${origin}/api/health`, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(500) })).ok) return;
    } catch (error) {
      if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error;
    }
    await setTimeout(250);
  }
  assert.fail(`Tracker did not become healthy at ${origin}`);
}

export async function request(origin, path, { status = 200, method = 'GET', body, cookie, from = origin } = {}) {
  const response = await fetch(`${origin}/api/${path}`, {
    method,
    headers: {
      Origin: from,
      Connection: 'close',
      ...(body && { 'Content-Type': 'application/json' }),
      ...(cookie && { Cookie: cookie }),
    },
    body: JSON.stringify(body),
  }).catch((cause) => { throw new Error(`${method} ${path} connection failed`, { cause }); });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${text}`);
  return { data: text ? JSON.parse(text) : undefined, headers: response.headers };
}

export async function register(origin, name) {
  const { headers } = await request(origin, 'auth/sign-up/email', {
    method: 'POST',
    body: { name, email: `${name}@example.com`, password: newSecret() },
  });
  const cookies = headers.getSetCookie().map((cookie) => cookie.split(';')[0]);
  assert.ok(cookies.some((cookie) => cookie.includes('session_token=')));
  return cookies.join('; ');
}

export async function checkAccountIsolation(origin) {
  await request(origin, 'tasks', { status: 401 });
  const owner = await register(origin, 'owner');
  const other = await register(origin, 'other');
  const { data: task } = await request(origin, 'tasks', {
    cookie: owner, method: 'POST', status: 201, body: { title: 'Private task' },
  });
  assert.deepEqual((await request(origin, 'tasks', { cookie: other })).data, []);
  await request(origin, `tasks/${task.id}`, {
    cookie: other, method: 'PATCH', status: 404, body: { completed: true },
  });
  await request(origin, `tasks/${task.id}`, { cookie: other, method: 'DELETE', status: 404 });
  assert.deepEqual((await request(origin, 'tasks', { cookie: owner })).data, [task]);
  return { owner, task };
}
