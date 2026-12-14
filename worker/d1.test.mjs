import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

test('bundled Worker isolates authenticated D1 projects and revisions', async (t) => {
  const origin = 'https://starter.test';
  const secret = randomBytes(32).toString('hex');
  const bundle = fileURLToPath(new URL('../.verify/worker-integration/index.js', import.meta.url));
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: bundle, modulesRoot: dirname(bundle),
    compatibilityDate: '2026-12-09', compatibilityFlags: ['nodejs_compat'], cf: false,
    d1Databases: { DB: 'worker-integration' },
    bindings: { BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: secret,
      GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture',GITHUB_CLIENT_ID: 'local-fixture', GITHUB_CLIENT_SECRET: 'local-fixture' },
  }));
  t.after(() => worker.dispose());
  const db = await worker.getD1Database('DB');
  for (const file of ['0001_auth.sql', '0002_projects.sql','0006_blueprints.sql','0007_studio.sql','0008_library.sql']) {
    const migration = await readFile(new URL(`./migrations/${file}`, import.meta.url), 'utf8');
    const statements = migration.trim().split(/;\s*(?=CREATE\b|$)/i).filter(Boolean);
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }

  // Only this test provisions fixture sessions. The Worker uses its normal authentication handler.
  const fixtures = betterAuth({ baseURL: origin, secret, database: db, plugins: [testUtils()] });
  const { test: fixture } = await fixtures.$context;
  const owner = await fixture.saveUser(fixture.createUser({ email: 'owner@example.test' }));
  const other = await fixture.saveUser(fixture.createUser({ email: 'other@example.test' }));
  const first = await fixture.getAuthHeaders({ userId: owner.id });
  const second = await fixture.getAuthHeaders({ userId: owner.id });
  const stranger = await fixture.getAuthHeaders({ userId: other.id });
  assert.notEqual(first.get('cookie'), second.get('cookie'));

  async function call(path, { session, method = 'GET', body, status = 200 } = {}) {
    const headers = new Headers(session);
    headers.set('Origin', origin);
    if (body) headers.set('Content-Type', 'application/json');
    const result = await worker.dispatchFetch(origin + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    const output = await result.json();
    assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(output)}`);
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
    return output;
  }

  assert.deepEqual((await call('/api/v1/status')).providers,['google','github']);
  for(const provider of ['google','github']){
    const result=await call('/api/auth/sign-in/social',{method:'POST',body:{provider,disableRedirect:true,callbackURL:origin+'/login/'}});
    const authURL=new URL(result.url);
    assert.equal(authURL.hostname,provider==='google'?'accounts.google.com':'github.com');
    assert.equal(authURL.searchParams.get('redirect_uri'),origin+'/api/auth/callback/'+provider);
  }
  const favorites='/api/v1/favorites';
  await call(favorites,{status:401});
  const favorite={method:'PUT',session:first,body:{version:0,items:['tracker']}};
  await call(favorites,favorite);
  await call(favorites,{...favorite,status:409});
  assert.deepEqual((await call(favorites,{session:stranger})).items,[]);
  assert.deepEqual((await call(favorites,{session:second})).items,['tracker']);
  const projects = '/api/v1/projects';
  assert.equal((await call('/api/auth/get-session', { session: first })).user.id, owner.id);
  await call(projects, { status: 401 });
  const draft = { schemaVersion: 1, configuration: 'tracker-local', brief: 'Private browser draft', tasks: [] };
  draft.blueprint={schemaVersion:2,studio:{font:'Georgia',entity:'Example',nav:'Guide',samples:['Demo'],assignments:{},decisions:''},configuration:draft.configuration,name:'Practice',slug:'practice',description:'',
    audience:'Students',roles:'',agent:'Codex',theme:'Plum',dark:false,setup:{},
    requirements:[{priority:'required',text:'Filter tasks',decision:'auto',check:'',area:'',afterPrevious:false}]};
  const created = await call(projects, { session: first, method: 'POST', body: { title: 'First draft', draft }, status: 201 });
  const item = `${projects}/${created.id}`;
  assert.deepEqual((await call(item, { session: second })).draft, draft);
  assert.deepEqual((await call(projects, { session: stranger })).projects, []);
  for (const suffix of ['', '/versions']) await call(item + suffix, { session: stranger, status: 404 });
  await call(item, { session: stranger, method: 'DELETE', status: 404 });
  const changed = await call(item, { session: second, method: 'PUT', body: { title: 'Second draft', draft, version: 1 } });
  assert.equal(changed.version, 2);
  await call(item, { session: first, method: 'PUT', body: { title: 'Stale draft', draft, version: 1 }, status: 409 });
  const restored = await call(`${item}/restore`, { session: first, method: 'POST', body: { version: 2, restoreVersion: 1 } });
  assert.equal(restored.title, 'First draft');
  assert.deepEqual(restored.draft.blueprint,draft.blueprint);
  assert.equal(restored.version, 3);
  assert.deepEqual((await call(`${item}/versions`, { session: second })).versions.map(({ version }) => version), [3, 2, 1]);

  for (let version = 3; version < 13; version++) {
    await call(item, { session: first, method: 'PUT', body: { title: `Revision ${version + 1}`, draft, version } });
  }
  assert.deepEqual((await call(`${item}/versions`, { session: second })).versions.map(({ version }) => version),
    [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  await call(`${item}/restore`, { session: first, method: 'POST', body: { version: 13, restoreVersion: 3 }, status: 404 });
  await call(item, { session: second, method: 'DELETE' });
  await call(item, { session: first, status: 404 });
  assert.deepEqual((await db.prepare('SELECT project_id FROM project_versions').all()).results, []);

  for (let index = 1; index <= 25; index++) {
    await call(projects, { session: first, method: 'POST', body: { title: `Quota fixture ${index}`, draft }, status: 201 });
  }
  const capped = await call(projects, { session: second, method: 'POST', body: { title: 'Overflow', draft }, status: 409 });
  assert.match(capped.error, /Delete an existing project/);
  assert.equal((await call(projects, { session: first })).projects.length, 25);
  await call(projects, { session: stranger, method: 'POST', body: { title: 'Independent account', draft }, status: 201 });

  await call('/api/auth/sign-out', { session: second, method: 'POST', body: {} });
  await call(projects, { session: second, status: 401 });
  assert.equal((await call(projects, { session: first })).projects.length, 25);
});
