import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { roles } from '../ops/roles.mjs';
import { migrate } from '../ops/database.mjs';
import { availablePort, newSecret, waitForTracker } from './tracker-harness.mjs';
import { verifyOperations } from './ops-harness.mjs';

test('Postgres starter integrates auth, domain invariants, and durable data', async (t) => {
  const project = JSON.parse(await readFile('project.json', 'utf8'));
  const kind = project.template.split('@')[0];
  const demoCounts = {
    inventory: "SELECT count(*)::int AS total FROM movements WHERE actor_id='demo'",
    incidents: "SELECT count(*)::int AS total FROM incidents WHERE owner_id='demo'",
    assignments: "SELECT count(*)::int AS total FROM assignments WHERE id='9790b6ae-5fc4-4a51-a992-1ace035c1c31'",
    events: "SELECT count(*)::int AS total FROM events WHERE id='b086b6c8-0a41-4dea-8087-06be7dad561f'",
    lending: "SELECT count(*)::int AS total FROM equipment WHERE tag='CAM-001'",
    volunteers: "SELECT count(*)::int AS total FROM shifts WHERE id='58448c10-9333-4883-b13d-2003a37f1155'",
  };
  assert.ok(Object.hasOwn(roles, kind));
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
  if (kind === 'grocery') {
    const legacy = new pg.Pool({ connectionString: url.href });
    try {
      await migrate(legacy, 'grocery', 'grocery/migrations/001-grocery.sql');
      await legacy.query(`INSERT INTO grocery_products VALUES ('LEGACY','Legacy product',NULL,499,0);
        INSERT INTO grocery_lots(id,sku,code,remaining) VALUES ('90f8df5e-0404-45dc-b86a-5919e1126efd','LEGACY','OLD-LOT',0);
        INSERT INTO grocery_movements(lot_id,kind,units,actor) VALUES ('90f8df5e-0404-45dc-b86a-5919e1126efd','receive',1,'legacy')`);
    } finally { await legacy.end(); }
  }
  if (kind === 'employees') {
    const legacy = new pg.Pool({ connectionString: url.href });
    try {
      await migrate(legacy, 'employees', 'employees/migrations/001-employees.sql');
      await legacy.query(`INSERT INTO staff_roles VALUES ('legacy-employee','employee');
        INSERT INTO employees VALUES ('legacy-employee','Legacy worker','Operations','Analyst',NULL,'2025-02-01',15);
        INSERT INTO employee_leave (employee_id,starts_on,ends_on,units) VALUES ('legacy-employee','2027-02-08','2027-02-08',1);
        INSERT INTO employee_leave_journal (employee_id,units,actor) VALUES ('legacy-employee',15,'legacy-hr')`);
    } finally { await legacy.end(); }
  }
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
  if (kind === 'grocery') {
    const upgraded = new pg.Client({ connectionString: url.href });
    await upgraded.connect();
    try {
      const { rows } = await upgraded.query(`SELECT version,p.name,p.department,l.code,m.delivery_id FROM starter_meta
        CROSS JOIN grocery_movements m JOIN grocery_lots l ON l.id = m.lot_id JOIN grocery_products p ON p.sku = l.sku
        WHERE m.actor = 'legacy'`);
      assert.deepEqual(rows, [{ version: 3, name: 'Legacy product', department: 'General', code: 'OLD-LOT', delivery_id: null }]);
    } finally { await upgraded.end(); }
  }
  if (kind === 'employees') {
    const upgraded = new pg.Pool({ connectionString: url.href });
    try {
      const { rows } = await upgraded.query(`SELECT version,e.name,e.balance,r.role,l.status,j.units,
        (SELECT count(*)::int FROM employee_attendance) AS shifts
        FROM starter_meta CROSS JOIN employees e JOIN staff_roles r ON r.user_id = e.id
        JOIN employee_leave l ON l.employee_id = e.id JOIN employee_leave_journal j ON j.employee_id = e.id
        WHERE e.id = 'legacy-employee'`);
      assert.deepEqual(rows, [{ version: 2, name: 'Legacy worker', balance: 15, role: 'employee', status: 'pending', units: 15, shifts: 0 }]);
    } finally { await upgraded.end(); }
  }
  const verifyPersistence = await verifyOperations(kind, origin, (role, id) => {
    execFileSync(process.execPath, ['ops/grant-role.mjs', kind, role, id], { env, encoding: 'utf8' });
  }, async (id) => {
    const fixture = new pg.Client({ connectionString: url.href });
    await fixture.connect();
    try { await fixture.query("UPDATE incidents SET created_at='2026-01-01T00:00:00Z', acknowledged_at='2026-01-01T00:01:00Z', resolved_at='2026-01-01T00:03:00Z' WHERE id=$1", [id]); }
    finally { await fixture.end(); }
  });
  await stop(); await start(); await verifyPersistence.verify();
  const seedArgs = ['ops/seed-demo.mjs', kind, ...(verifyPersistence.demoAccountId ? [verifyPersistence.demoAccountId] : [])];
  for (let i = 0; i < 2; i++) execFileSync(process.execPath, seedArgs, { env, encoding: 'utf8' });
  if (verifyPersistence.verifyDemo) await verifyPersistence.verifyDemo();
  if (!Object.hasOwn(demoCounts, kind) && kind !== 'supplier-quotes') return;
  const fixture = new pg.Client({ connectionString: url.href });
  await fixture.connect();
  try {
    if (kind === 'supplier-quotes') {
      await assert.rejects(fixture.query('UPDATE purchase_requests SET selected_quote_id = $1 WHERE id = $2',
        [verifyPersistence.foreignQuoteId, verifyPersistence.requestId]), { code: '23503', constraint: 'selected_quote_matches_request' });
      return;
    }
    assert.equal((await fixture.query(demoCounts[kind])).rows[0].total, 1);
  } finally { await fixture.end(); }
});
