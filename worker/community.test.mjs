import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { archiveProject } from '../site/archive.mjs';
import { inspectCommunityPackage } from '../community/package.mjs';
import { availablePort } from '../tests/tracker-harness.mjs';
import { startCommunityPreview } from './community-preview.mjs';
import { cleanCommunity } from './community.mjs';

const prefix = '/api/v1/community';
const origin = 'http://127.0.0.1:4547';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const screenshot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXhoAAAAASUVORK5CYII=', 'base64');
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const fixtureManifest = { schemaVersion: 1, slug: 'community-retail', version: '1.0.0', license: 'MIT' };
const metadata = (manifest = fixtureManifest) => ({ manifest, title: 'Community retail pilot',
  description: 'A complete demonstration storefront with inventory and order fulfillment.', category: 'Retail',
  demoUrl: 'https://example.test/retail', screenshotCount: 1, rightsConfirmed: true });

async function project() {
  const catalog = createCatalog(JSON.parse(await read('catalog/catalog.json')));
  const sources = Object.fromEntries(await Promise.all(sourcePaths(catalog, 'retail').map(async (path) => [path, await read(path)])));
  return composeProject(catalog, sources, 'retail-docker-auth');
}

function packageBytes(files, manifest = fixtureManifest) {
  return archiveProject(new Map([...files, ['starterkit.json', JSON.stringify(manifest)]]));
}

async function setup(t) {
  const secret = randomBytes(32).toString('hex');
  const reviewerId = 'fixture-maintainer';
  const bundle = fileURLToPath(new URL('../.verify/worker-integration/index.js', import.meta.url));
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: bundle, modulesRoot: dirname(bundle), compatibilityDate: '2026-12-09',
    compatibilityFlags: ['nodejs_compat'], cf: false,
    d1Databases: { DB: 'community-integration' }, r2Buckets: { COMMUNITY_FILES: 'community-integration' },
    bindings: { BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: secret, GITHUB_CLIENT_ID: 'fixture', GITHUB_CLIENT_SECRET: 'fixture',
      COMMUNITY_ENABLED: 'true', COMMUNITY_REVIEWER_IDS: reviewerId },
  }));
  t.after(() => worker.dispose());
  const db = await worker.getD1Database('DB');
  for (const migration of ['0001_auth.sql', '0002_projects.sql', '0003_community.sql']) {
    const contents = await read(`worker/migrations/${migration}`);
    await db.batch(contents.trim().split(/;\s*(?=CREATE\b|$)/i).filter(Boolean).map((statement) => db.prepare(statement)));
  }
  const auth = betterAuth({ baseURL: origin, secret, database: db, plugins: [testUtils()] });
  const { test: fixture } = await auth.$context;
  const signIn = async (id, name) => {
    const user = await fixture.saveUser(fixture.createUser({ id, email: `${id}@example.test`, name }));
    assert.equal(user.id, id);
    return fixture.getAuthHeaders({ userId: user.id });
  };
  return { worker, db, owner: await signIn('fixture-owner', 'Casey Creator'),
    stranger: await signIn('fixture-stranger', 'Another Creator'), reviewer: await signIn(reviewerId, 'Site Maintainer') };
}

function client(worker) {
  return async (path, options = {}) => {
    const headers = new Headers(options.session);
    headers.set('Origin', options.origin ?? origin);
    const method = options.method ?? 'GET';
    let body;
    if (options.bytes) {
      body = options.bytes;
      headers.set('Content-Type', options.type ?? 'application/zip');
      headers.set('X-Upload-Length', String(options.length ?? body.byteLength));
      headers.set('X-Upload-Sha256', options.hash ?? sha(body));
    } else if (options.data) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(options.data);
    }
    const response = await worker.dispatchFetch(origin + prefix + path, { method, headers, body });
    const expected = options.status ?? 200;
    if (options.download) {
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(response.status, expected, bytes.toString('utf8').slice(0, 200));
      return { response, bytes };
    }
    const data = await response.json();
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
    return data;
  };
}

test('community package checks the real starter and rejects unsafe and incomplete archives', async () => {
  const files = await project();
  assert.deepEqual(inspectCommunityPackage(packageBytes(files)), fixtureManifest);
  assert.throws(() => inspectCommunityPackage(packageBytes(new Map([...files, ['.env', 'KEY=fixture']]))), /unsafe|excluded/i);
  assert.throws(() => inspectCommunityPackage(packageBytes(new Map([...files, ['.github/workflows/fixture.yml', 'name: fixture']]))), /Remove/);
  assert.throws(() => inspectCommunityPackage(archiveProject(new Map([['README.md', 'Incomplete project']]))), /starterkit.json/);
});

test('the bundled Worker isolates uploads and publishes only reviewed immutable versions', async (t) => {
  const { worker, db, owner, stranger, reviewer } = await setup(t);
  const call = client(worker);
  const files = await project();
  const post = (path, session, data, status) => call(path, { session, method: 'POST', data, status });
  const draft = async (manifest) => (await post('/submissions', owner, metadata(manifest), 201)).id;
  const put = (id, slot, bytes, status = 201, extra = {}) => call(`/submissions/${id}/${slot}`, {
    session: owner, method: 'PUT', bytes, status, ...extra,
  });
  const filesFor = async (id, bytes) => {
    await put(id, 'archive', bytes);
    await put(id, '1', screenshot);
    await post(`/submissions/${id}/submit`, owner);
  };

  assert.deepEqual(await call('/status'), { enabled: true });
  assert.deepEqual(await call('/session', { session: reviewer }), {
    signedIn: true, reviewer: true, githubSignIn: true, demoSignIn: false,
  });
  const github = await worker.dispatchFetch(`${origin}/api/auth/sign-in/social`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'github', callbackURL: `${origin}/?view=community` }),
  });
  assert.equal(github.status, 200);
  const authorization = new URL((await github.json()).url);
  assert.equal(authorization.origin, 'https://github.com');
  assert.equal(authorization.searchParams.get('redirect_uri'), `${origin}/api/auth/callback/github`);
  assert.equal((await worker.dispatchFetch(`${origin}/api/v1/community-preview/session`, { method: 'POST' })).status, 404);
  await post('/submissions', undefined, metadata(), 401);
  await call('/queue', { session: owner, status: 403 });
  await call('/submissions', { session: owner, method: 'POST', data: metadata(), origin: 'https://outside.test', status: 403 });
  const first = await draft();
  await post('/submissions', owner, metadata(), 409);
  await call(`/submissions/${first}`, { session: stranger, status: 404 });
  const bytes = packageBytes(files);
  await put(first, 'archive', bytes, 400, { hash: 'a'.repeat(64) });
  await put(first, 'archive', bytes, 400, { length: bytes.byteLength - 1 });
  await put(first, '1', Buffer.from('<svg/>'), 415);
  await post(`/submissions/${first}/submit`, owner, undefined, 409);
  await filesFor(first, bytes);
  await put(first, 'archive', bytes, 409);
  assert.deepEqual((await call('/templates')).templates, []);
  await post(`/submissions/${first}/review`, owner, { decision: 'request_changes', note: 'Fixture feedback' }, 403);
  await post(`/submissions/${first}/review`, reviewer, { decision: 'approve', sha256: 'a'.repeat(64), verified: true }, 409);
  await post(`/submissions/${first}/review`, reviewer, { decision: 'request_changes', note: 'Add a setup example.' });
  assert.equal((await call(`/submissions/${first}`, { session: owner })).submission.reviewNote, 'Add a setup example.');

  const second = await draft();
  await filesFor(second, bytes);
  const { submission } = await call(`/submissions/${second}`, { session: reviewer });
  await call(`/templates/${submission.listingId}/${second}/archive`, { status: 404 });
  await post(`/submissions/${second}/review`, reviewer, { decision: 'approve', sha256: sha(bytes), verified: true });
  const page = await call('/templates?q=retail&category=Retail');
  assert.equal(page.templates.length, 1);
  assert.deepEqual((await call('/templates?category=Education')).templates, []);
  const [listing] = page.templates;
  const published = await call(`/templates/${listing.id}/${second}/archive`, { download: true });
  assert.deepEqual(published.bytes, Buffer.from(bytes));
  assert.match(published.response.headers.get('Content-Disposition'), /^attachment;/);
  await post('/submissions', owner, metadata(), 409);

  const manifest = { ...fixtureManifest, version: '1.1.0' };
  const third = await draft(manifest);
  const updated = packageBytes(files, manifest);
  await filesFor(third, updated);
  assert.equal((await call(`/templates/${listing.id}`)).template.version, '1.0.0');
  await post(`/submissions/${third}/review`, reviewer, { decision: 'approve', sha256: sha(updated), verified: true });
  assert.equal((await call(`/templates/${listing.id}`)).template.sha256, sha(updated));
  const expectedAsset = await db.prepare('SELECT sha256 FROM community_assets WHERE submission_id=? AND slot=?').bind(third, 'archive').first();
  assert.equal(expectedAsset.sha256, sha(updated));
  await post(`/listings/${listing.id}/unlist`, reviewer);
  await call(`/templates/${listing.id}`, { status: 404 });
  await call(`/templates/${listing.id}/${second}/archive`, { status: 404 });

  const stale = (await post('/submissions', stranger, metadata(), 201)).id;
  await put(stale, 'archive', bytes, 201, { session: stranger });
  const now = Date.now();
  await db.prepare('UPDATE community_submissions SET updated_at=? WHERE id IN (?,?)')
    .bind(now - 31 * 86_400_000, first, stale).run();
  const bucket = await worker.getR2Bucket('COMMUNITY_FILES');
  await cleanCommunity({ DB: db, COMMUNITY_FILES: bucket, COMMUNITY_ENABLED: 'true' }, now);
  assert.equal((await call(`/submissions/${stale}`, { session: stranger })).submission.status, 'withdrawn');
  await call(`/submissions/${stale}/archive`, { session: stranger, status: 404 });
  await call(`/submissions/${first}/archive`, { session: owner, status: 404 });
  const retained = await call(`/submissions/${third}/archive`, { session: owner, download: true });
  assert.deepEqual(retained.bytes, Buffer.from(updated));
});

test('browser contributor and maintainer share a template with an anonymous visitor', { timeout: 60_000 }, async (t) => {
  const { worker, owner, reviewer } = await setup(t);
  const files = await project();
  const uploaded = packageBytes(files);
  const { chromium } = await import('../site/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const fileTypes = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

  async function pageFor(session) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route(`${origin}/**`, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/api/')) {
        const headers = new Headers(await request.allHeaders());
        if (session?.has('cookie')) headers.set('cookie', session.get('cookie'));
        const response = await worker.dispatchFetch(request.url(), {
          method: request.method(), headers, body: request.postDataBuffer() ?? undefined,
        });
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()) });
      } else {
        const file = path === '/' ? 'index.html' : path === '/community/' ? 'community/index.html' : path.slice(1);
        if (!/^(index\.html|community\/index\.html|assets\/[a-z0-9_.-]+)$/i.test(file)) { await route.abort(); return; }
        await route.fulfill({ body: await readFile(new URL(`../site-dist/${file}`, import.meta.url)),
          contentType: fileTypes[file.split('.').at(-1)] ?? 'application/octet-stream' });
      }
    });
    await page.goto(`${origin}/community/`);
    return page;
  }

  const contributor = await pageFor(owner);
  const maintainer = await pageFor(reviewer);
  async function submit() {
    await contributor.getByRole('button', { name: 'Submit a template', exact: true }).click();
    await contributor.getByLabel('Template name').fill(metadata().title);
    await contributor.getByLabel('Description').fill(metadata().description);
    await contributor.getByLabel('Category').selectOption('Retail');
    await contributor.getByLabel('Project ZIP').setInputFiles({ name: 'project.zip', mimeType: 'application/zip', buffer: Buffer.from(uploaded) });
    await contributor.getByLabel('Screenshots').setInputFiles({ name: 'preview.png', mimeType: 'image/png', buffer: screenshot });
    await contributor.getByLabel('I can publish this project', { exact: false }).check();
    await contributor.getByRole('button', { name: 'Submit for review' }).click();
    await contributor.getByText('Template submitted for review.').waitFor();
  }
  async function review() {
    await maintainer.getByRole('button', { name: 'Maintainer queue' }).click();
    await maintainer.getByRole('button', { name: 'Community retail pilot · v1.0.0' }).click();
  }
  await submit();
  await review();
  await maintainer.getByLabel('Review feedback').fill('Add an operator example.');
  await maintainer.getByRole('button', { name: 'Request changes' }).click();
  await maintainer.getByText('Feedback sent to the contributor.').waitFor();
  await contributor.getByRole('button', { name: 'My submissions' }).click();
  await contributor.getByRole('button', { name: 'Community retail pilot · v1.0.0' }).click();
  await contributor.getByText('Add an operator example.').waitFor();
  await submit();
  await review();
  await maintainer.getByLabel('Verified ZIP checksum').fill(sha(uploaded));
  await maintainer.getByLabel('I checked the archive', { exact: false }).check();
  await maintainer.getByRole('button', { name: 'Approve and publish' }).click();
  await maintainer.getByText('Template published.').waitFor();
  const visitor = await pageFor();
  await visitor.getByRole('link', { name: 'Community retail pilot' }).click();
  const [download] = await Promise.all([
    visitor.waitForEvent('download'), visitor.getByRole('link', { name: 'Download ZIP' }).click(),
  ]);
  assert.deepEqual(await readFile(await download.path()), Buffer.from(uploaded));
  assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('the loopback Community preview signs in with sample roles and signs out', { timeout: 60_000 }, async (t) => {
  const preview = await startCommunityPreview({ port: await availablePort() });
  t.after(() => preview.close());
  const { origin } = preview;
  const session = `${origin}/api/v1/community-preview/session`;
  assert.equal((await fetch(session, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://outside.test' },
    body: JSON.stringify({ role: 'maintainer' }) })).status, 403);
  assert.equal((await fetch(`${origin}/api/auth/sign-in/social`, { method: 'POST' })).status, 503);

  const { chromium } = await import('../site/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${origin}/?view=community`);
  await page.getByRole('link', { name: 'Alder & Orbit sample storefront' }).waitFor();
  const contributor = page.getByRole('button', { name: 'Continue as demo contributor' });
  const maintainer = page.getByRole('button', { name: 'Continue as demo maintainer' });
  const queue = page.getByRole('button', { name: 'Maintainer queue' });
  const signOut = page.getByRole('button', { name: 'Sign out' });
  await contributor.click();
  await page.getByRole('button', { name: 'Submit a template' }).waitFor();
  assert.equal(await queue.count(), 0);
  assert.equal((await page.request.get(`${origin}/api/v1/community/queue`)).status(), 403);
  await signOut.click();
  await maintainer.click();
  await queue.click();
  await page.getByRole('heading', { name: 'Maintainer review' }).waitFor();
  await signOut.click();
  await contributor.waitFor();
  assert.equal((await page.request.get(`${origin}/api/v1/community/queue`)).status(), 401);
  assert.equal(await page.getByRole('button', { name: 'Sign in with GitHub to contribute' }).count(), 0);
  assert.equal(new URL(page.url()).origin, origin);
});
