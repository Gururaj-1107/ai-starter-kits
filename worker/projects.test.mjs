import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handleProjects } from './projects.mjs';

test('private drafts enforce ownership, optimistic updates, retention, and deletion', async (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  for (const file of ['0001_auth.sql', '0002_projects.sql','0006_blueprints.sql','0007_studio.sql']) database.exec(readFileSync(new URL(`./migrations/${file}`, import.meta.url), 'utf8'));
  const user = database.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?, ?, ?, 1, '2026-12-09', '2026-12-09')");
  user.run('a', 'A', 'a@example.com'); user.run('b', 'B', 'b@example.com');
  const db = { prepare(sql) { return { bind(...args) { const statement = database.prepare(sql); return {
    first: async () => statement.get(...args), all: async () => ({ results: statement.all(...args) }),
  }; } }; } };
  const supported = new Set(['tracker-local']);
  const draft = { schemaVersion: 1, configuration: 'tracker-local', brief: 'Private description', tasks: [] };
  async function call(path, method = 'GET', body, owner = 'a', origin = 'https://starter.test') {
    const response = await handleProjects(new Request(`https://starter.test/api/v1/projects${path}`, {
      method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    }), db, owner, supported);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return { status: response.status, data: await response.json() };
  }
  assert.equal((await call('', 'GET', undefined, '')).status, 401);
  assert.equal((await call('', 'POST', { title: 'Draft', draft }, 'a', 'https://elsewhere.test')).status, 403);
  assert.equal((await call('', 'POST', { title: 'Draft', draft: { ...draft, configuration: 'unsupported' } })).status, 400);
  assert.equal((await call('', 'POST', { title: 'Draft', draft, oversized: 'x'.repeat(33_000) })).status, 400);
  const blueprint={schemaVersion:1,name:'Private',slug:'private',description:'',audience:'',roles:'',
    setup:{},configuration:'tracker-local',theme:'Ocean',dark:false,agent:'Codex',
    requirements:[{text:'Add filters',area:'',check:'',priority:'required',decision:'auto',afterPrevious:false}]};
  const save=plan=>call('','POST',{title:'Plan',draft:{...draft,blueprint:plan}});
  assert.equal((await save({...blueprint,configuration:'other'})).status,400);
  assert.equal((await save({...blueprint,path:'unsafe'})).status,400);
  const saved=await save(blueprint);
  assert.equal(saved.status,201);
  assert.deepEqual((await call('/'+saved.data.id)).data.draft.blueprint,blueprint);
  assert.equal((await call('/'+saved.data.id,'GET',undefined,'b')).status,404);
  await call('/'+saved.data.id,'DELETE',{version:1});
  const created = await call('', 'POST', { title: 'Original', draft });
  assert.equal(created.status, 201);
  const id = '/' + created.data.id;
  assert.deepEqual((await call('', 'GET', undefined, 'b')).data.projects, []);
  for (const [path, method, body] of [[id, 'GET'], [id + '/versions', 'GET'], [id, 'PUT', { title: 'Blocked', draft, version: 1 }],
    [id + '/restore', 'POST', { version: 1, restoreVersion: 1 }], [id, 'DELETE']]) {
    assert.equal((await call(path, method, body, 'b')).status, 404);
  }
  const race = await Promise.all(['A', 'B'].map((title) => call(id, 'PUT', { title, draft, version: 1 })));
  assert.deepEqual(race.map(({ status }) => status).sort(), [200, 409]);
  const restored = await call(id + '/restore', 'POST', { version: 2, restoreVersion: 1 });
  assert.equal(restored.data.title, 'Original');
  assert.equal(restored.data.version, 3);
  for (let version = 3; version <= 12; version++) assert.equal((await call(id, 'PUT', { title: 'Revision', draft, version })).status, 200);
  assert.deepEqual((await call(id + '/versions')).data.versions.map(({ version }) => version), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  assert.equal((await call(id, 'DELETE')).status, 200);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM project_versions').get().total, 0);
  for (let i = 0; i < 25; i++) assert.equal((await call('', 'POST', { title: 'Draft', draft })).status, 201);
  assert.equal((await call('', 'POST', { title: 'Limit', draft })).status, 409);
});
