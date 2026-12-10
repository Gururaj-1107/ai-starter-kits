import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const wrangler = fileURLToPath(new URL('./node_modules/wrangler/bin/wrangler.js', import.meta.url));
const verifyDirectory = fileURLToPath(new URL('../.verify', import.meta.url));

function d1(cwd, ...args) {
  return execFileSync(process.execPath, [wrangler, 'd1', ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, timeout: 30_000,
  });
}

function read(cwd, sql) {
  return JSON.parse(d1(cwd, 'execute', 'DB', '--local', '--json', '--command', sql)).map(({ results }) => results);
}

test('Wrangler restores a populated D1 database with its revision history and triggers', (t) => {
  mkdirSync(verifyDirectory, { recursive: true });
  const root = mkdtempSync(join(verifyDirectory, 'd1-recovery-'));
  assert.equal(dirname(root), verifyDirectory);
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));

  const [source, restored] = ['source', 'restored'].map((name) => {
    const directory = join(root, name);
    mkdirSync(directory);
    writeFileSync(join(directory, 'wrangler.json'), JSON.stringify({
      name: 'starter-kits-recovery-test',
      compatibility_date: '2026-12-09',
      d1_databases: [{ binding: 'DB', database_name: 'recovery-test',
        database_id: '00000000-0000-0000-0000-000000000000', migrations_dir: '../../../worker/migrations' }],
    }));
    return directory;
  });

  d1(source, 'migrations', 'apply', 'DB', '--local');
  d1(source, 'execute', 'DB', '--local', '--command', `
    INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
      VALUES ('recovery-owner', 'Synthetic Owner', 'owner@example.test', 1, 1, 1);
    INSERT INTO projects (id, owner_id, title, draft, updated_at)
      VALUES ('recovery-project', 'recovery-owner', 'First revision', '{}', 1);
    UPDATE projects SET title = 'Second revision', version = 2, updated_at = 2
      WHERE id = 'recovery-project';
  `);

  const snapshot = join(root, 'snapshot.sql');
  d1(source, 'export', 'DB', '--local', '--output', snapshot);
  d1(restored, 'execute', 'DB', '--local', '--file', snapshot);

  const inspect = `
    SELECT * FROM user ORDER BY id;
    SELECT * FROM projects ORDER BY id;
    SELECT * FROM project_versions ORDER BY project_id, version;
    PRAGMA foreign_key_check;
  `;
  const expected = read(source, inspect);
  assert.equal(expected[0].length, 1);
  assert.equal(expected[1].length, 1);
  assert.deepEqual(expected[2].map(({ version }) => version), [1, 2]);
  assert.deepEqual(expected[3], []);
  assert.deepEqual(read(restored, inspect), expected);

  const [, history] = read(restored, `
    UPDATE projects SET title = 'After recovery', version = 3, updated_at = 3 WHERE id = 'recovery-project';
    SELECT version, title FROM project_versions ORDER BY version;
  `);
  assert.deepEqual(history.at(-1), { version: 3, title: 'After recovery' });
});
