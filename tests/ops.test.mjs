import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { availablePort, newSecret, waitForTracker } from './tracker-harness.mjs';
import { verifyOperations } from './ops-harness.mjs';

test('Postgres starter integrates auth, domain invariants, and durable data', async (t) => {
  const project = JSON.parse(await readFile('project.json', 'utf8'));
  const kind = project.template.split('@')[0];
  assert.ok(['inventory', 'incidents', 'supplier-quotes', 'plant-care'].includes(kind));
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Run tests against the local Compose database.');
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  const name = 'starter_test_' + randomBytes(8).toString('hex');
  let created = false;
  let child;
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit'); child.kill(); await exited;
  }
  t.after(async () => {
    await stop();
    try { if (created) await admin.query(`DROP DATABASE ${name} WITH (FORCE)`); }
    finally { await admin.end(); }
  });
  await admin.query(`CREATE DATABASE ${name}`);
  created = true;
  url.pathname = '/' + name;
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATABASE_URL: url.href, BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: newSecret() };
  async function start() {
    child = spawn(process.execPath, [`${kind}/server.mjs`], { env });
    let errors = '';
    child.stderr.on('data', (chunk) => { errors += chunk; });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null, errors));
    assert.equal((await fetch(origin)).status, 200, 'Build before running the smoke test.');
  }
  await start();
  const verifyPersistence = await verifyOperations(kind, origin, (role, id) => {
    execFileSync(process.execPath, ['ops/grant-role.mjs', kind, role, id], { env, encoding: 'utf8' });
  }, async (id) => {
    const fixture = new pg.Client({ connectionString: url.href });
    await fixture.connect();
    try { await fixture.query("UPDATE incidents SET created_at='2026-01-01T00:00:00Z', acknowledged_at='2026-01-01T00:01:00Z', resolved_at='2026-01-01T00:03:00Z' WHERE id=$1", [id]); }
    finally { await fixture.end(); }
  });
  await stop(); await start(); await verifyPersistence.verify();
  for (let i = 0; i < 2; i++) execFileSync(process.execPath, ['ops/seed-demo.mjs', kind], { env, encoding: 'utf8' });
  if (kind === 'plant-care') return verifyPersistence.verifyDemo();
  const fixture = new pg.Client({ connectionString: url.href });
  await fixture.connect();
  try {
    if (kind === 'supplier-quotes') {
      await verifyPersistence.verifyDemo();
      await assert.rejects(fixture.query('UPDATE purchase_requests SET selected_quote_id = $1 WHERE id = $2',
        [verifyPersistence.foreignQuoteId, verifyPersistence.requestId]), { code: '23503', constraint: 'selected_quote_matches_request' });
      return;
    }
    const query = kind === 'inventory'
      ? "SELECT count(*)::int AS total FROM movements WHERE actor_id='demo'"
      : "SELECT count(*)::int AS total FROM incidents WHERE owner_id='demo'";
    assert.equal((await fixture.query(query)).rows[0].total, 1);
  } finally { await fixture.end(); }
});
