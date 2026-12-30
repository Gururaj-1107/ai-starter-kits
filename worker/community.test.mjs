import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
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
import { qualityReport, qualityReviewSchema, qualityRubric } from '../community/quality.mjs';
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
  demoUrl: 'https://example.test/retail', sourceUrl: 'https://github.com/example/retail', stack:['React'], screenshotCount: 1, rightsConfirmed: true });
const score = (rating = 4) => ({ rubricVersion: 1, testedConfiguration: 'Fixture Docker Compose',
  factors: Object.fromEntries(qualityRubric.map(({ id }) => [id, { rating, note: 'Fixture evidence.' }])) });

test('the rubric applies all 100 points and accepts only complete evidenced integer ratings', () => {
  const reviewedOn = '2026-12-12';
  assert.equal(qualityRubric.length, 14);
  assert.equal(qualityRubric.reduce((total, { weight }) => total + weight, 0), 100);
  assert.equal(qualityReport({ ...score(0), reviewedOn }).total, 0);
  assert.equal(qualityReport({ ...score(5), reviewedOn }).total, 100);
  const review = score(0);
  review.factors.reliability.rating = 4;
  assert.equal(qualityReport({ ...review, reviewedOn }).total, 5.6);
  assert.equal(qualityReviewSchema.safeParse(review).success, true);
  for (const rating of [-1, 6, 4.5, '4']) {
    review.factors.reliability.rating = rating;
    assert.equal(qualityReviewSchema.safeParse(review).success, false);
  }
  review.factors.reliability = { rating: 4, note: ' ' };
  assert.equal(qualityReviewSchema.safeParse(review).success, false);
  delete review.factors.reliability;
  assert.equal(qualityReviewSchema.safeParse(review).success, false);
});

async function project() {
  const catalog = createCatalog(JSON.parse(await read('catalog/catalog.json')));
  const sources = Object.fromEntries(await Promise.all(sourcePaths(catalog, 'retail').map(async (path) => [path, await read(path)])));
  return composeProject(catalog, sources, 'retail-docker-auth');
}

function packageBytes(files, manifest = fixtureManifest) {
  return archiveProject(new Map([...files, ['starterkit.json', JSON.stringify(manifest)]]));
}

async function applyMigration(db, migration) {
  const contents = await read(`worker/migrations/${migration}`);
  await db.batch(contents.trim().split(/;\s*(?=(?:CREATE|INSERT)\b|$)/i).filter(Boolean).map((statement) => db.prepare(statement)));
}

async function setup(t, { legacy = false } = {}) {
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
    await applyMigration(db, migration);
  }
  if (!legacy) {
    await applyMigration(db, '0004_community_creators.sql');
    await applyMigration(db, '0005_community_quality.sql');
    await applyMigration(db, '0011_submission_stack.sql');
    await applyMigration(db, '0012_submission_guide.sql');
    await applyMigration(db, '0013_review_history.sql');
    await applyMigration(db, '0014_template_reports.sql');
    await applyMigration(db, '0015_community_retests.sql');
    await applyMigration(db,'0020_creator_review.sql');
  }
  const auth = betterAuth({ baseURL: origin, secret, database: db, plugins: [testUtils()] });
  const { test: fixture } = await auth.$context;
  const signIn = async (id, name) => {
    const user = await fixture.saveUser(fixture.createUser({ id, emailVerified:true, email: `${id}@example.test`, name }));
    assert.equal(user.id, id);
    if (id !== reviewerId) {
      await db.prepare(`INSERT INTO account(id,accountId,providerId,userId,createdAt,updatedAt)
        VALUES(?,?,'github',?,?,?)`).bind(id,id,id,Date.now(),Date.now()).run();
    }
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
    if (options.previousHash) headers.set('If-Match', '"'+options.previousHash+'"');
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

test('review checklist requires distinct confirmations on answered issues',async()=>{
 const {reviewChanges}=await import('../community/review21.mjs');
 const open=['a','b'].map(id=>({id,blocking:true,reply:'fixed'}));
 const decision={decision:'approve',confirmed:['a']};
 assert.equal(reviewChanges(open,decision),null);
 assert.deepEqual(reviewChanges(open,{...decision,decision:'request_changes'}).map(i=>i.resolved),[true,false]);
 assert.equal(reviewChanges(open,{...decision,confirmed:['a','a']}),null);
 assert.equal(reviewChanges(open,{...decision,confirmed:['a','c']}),null);
 assert.ok(reviewChanges(open,{...decision,confirmed:['a','b']}).every(i=>i.resolved));
 assert.equal(reviewChanges([{...open[0],reply:''}],decision),null);
});

test('community package checks the real starter and rejects unsafe and incomplete archives', async () => {
  const files = await project();
  assert.deepEqual(inspectCommunityPackage(packageBytes(files)), fixtureManifest);
  assert.throws(() => inspectCommunityPackage(packageBytes(new Map([...files, ['.env', 'KEY=fixture']]))), /unsafe|excluded/i);
  assert.throws(() => inspectCommunityPackage(packageBytes(new Map([...files, ['.github/workflows/fixture.yml', 'name: fixture']]))), /Remove/);
  assert.throws(() => inspectCommunityPackage(archiveProject(new Map([['README.md', 'Incomplete project']]))), /starterkit.json/);
});

test('a creator can replace one rejected asset and resubmit the original draft', async t => {
  const { worker, owner, reviewer, stranger } = await setup(t);
  const call = client(worker);
  const manifest = {...fixtureManifest,schemaVersion:2};
  const guide = {setup:'go run .',test:'go test ./...',example:'Print a sample',handoff:'Add a date'};
  const data = {...metadata(manifest),stack:['Go'],guide};
  const {id} = await call('/submissions', {method:'POST', session:owner, data, status:201});
  const path = '/submissions/' + id;
  const files = new Map([
    ['README.md',guide.setup], ['LICENSE',await read('LICENSE')], ['PROJECT.md',guide.example],
    ['AGENTS.md',guide.test], ['prompts/task-1.md',guide.handoff], ['go.mod','module example.org/revision'],
    ['main.go','package main\nfunc main() { println("sample") }'],
  ]);
  const archive = packageBytes(files,manifest);
  const send = (slot, bytes, status=201) => call(path+'/'+slot, {method:'PUT', session:owner, bytes, status});
  await send('archive', new Uint8Array([1,2,3]), 400);
  await send('archive', archive);
  await send('1', screenshot);
  await call(path+'/submit', {method:'POST',session:owner});
  await send('archive',archive,409);
  await call(path+'/review', {method:'POST',session:reviewer,data:{decision:'request_changes',round:1,sha256:sha(archive),note:'Revise setup.',
    issues:[{category:'Installation',description:'Missing instructions',expected:'Show commands',path:'README.md',blocking:true}]}});
  await call(path+'/revise', {method:'POST',session:stranger,status:404});
  await call(path+'/revise', {method:'POST',session:owner});
  files.set('README.md', 'Updated installation instructions');
  const replacement = packageBytes(files,manifest);
  await send('archive', replacement, 409);
  await call(path+'/archive',{method:'PUT',session:owner,bytes:replacement,previousHash:sha(archive),status:201});
  const revision = await call(path, {session:owner});
  assert.equal(revision.assets.find(a=>a.slot==='archive').sha256, sha(replacement));
  assert.equal(revision.assets.find(a=>a.slot==='1').sha256, sha(screenshot));
  guide.example = 'Check that the program prints sample';
  const { title, description, category, sourceUrl, stack } = data;
  await call(path+'/submit', {method:'POST',session:owner,data:{title,description,category,sourceUrl,stack,guide,round:1,digest:sha(replacement)},status:400});
  assert.equal((await call('/submissions',{session:owner})).notifications[0].outcome,'changes_requested');
  assert.equal((await call('/submissions',{session:stranger})).notifications.length,0);
  const issue=revision.submission.issues[0];
  await call(path+'/submit',{method:'POST',session:owner,data:{title,description,category,sourceUrl,stack,guide,round:1,digest:sha(replacement),replies:{[issue.id]:'Added commands'}}});
  const corrected = await call(path,{session:owner});
  assert.equal(corrected.submission.status,'pending');
  assert.deepEqual(corrected.submission.guide,guide);
  assert.equal(corrected.history[0].note,'Revise setup.');
  assert.equal(corrected.events[0].issues[0].reply,'Added commands');
  for(const round of [1,2])await call(path+'/review',{method:'POST',session:reviewer,status:409,data:{decision:'approve',round,sha256:sha(replacement),verified:true,quality:score(),confirmed:round===1?[issue.id]:[]}});
  const reject={method:'POST',session:reviewer,data:{decision:'reject',round:2,sha256:sha(replacement),note:'Cannot confirm rights.'}};
  await call(path+'/review',{...reject,session:owner,status:403});
  await call(path+'/review',reject);
  const closed=await call(path,{session:owner});
  assert.equal(closed.submission.status,'rejected');
  assert.equal(closed.history.length,2);
  await call(path+'/revise',{method:'POST',session:owner,status:409});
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
    signedIn: true, reviewer: true, canPublish: false, githubSignIn: true, demoSignIn: false,
  });
  await post('/submissions',reviewer,metadata(),403);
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
  assert.equal((await call(`/submissions/${first}`, { session: owner })).submission.isPublic, false);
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
  await post(`/submissions/${first}/review`, owner, { decision: 'request_changes',round:1,sha256:sha(bytes), note: 'Fixture feedback' }, 403);
  await post(`/submissions/${first}/review`, reviewer, { decision: 'approve',round:1, sha256: 'a'.repeat(64), verified: true, quality: score() }, 409);
  await post(`/submissions/${first}/review`, reviewer, { decision: 'request_changes',round:1,sha256:sha(bytes), note: 'Add a setup example.' });
  assert.equal((await call(`/submissions/${first}`, { session: owner })).submission.reviewNote, 'Add a setup example.');

  const second = await draft();
  await filesFor(second, bytes);
  const { submission } = await call(`/submissions/${second}`, { session: reviewer });
  await call(`/templates/${submission.listingId}/${second}/archive`, { status: 404 });
  const approve = { decision: 'approve',round:1, sha256: sha(bytes), verified: true };
  await post(`/submissions/${second}/review`, reviewer, approve, 400);
  await post(`/submissions/${second}/review`, reviewer, { ...approve, quality: { ...score(), total: 100 } }, 400);
  await post(`/submissions/${second}/review`, reviewer, { ...approve, quality: score() });
  const page = await call('/templates?q=retail&category=Retail');
  assert.equal(page.templates.length, 1);
  assert.equal((await call('/templates?stack=React')).templates.length,1);
  assert.equal((await call('/templates?stack=Go')).templates.length,0);
  assert.deepEqual((await call('/templates?category=Education')).templates, []);
  const [listing] = page.templates;
  const { creator } = listing;
  assert.equal(listing.quality.total, 80);
  assert.equal(Object.hasOwn(listing.quality, 'factors'), false);
  assert.match(creator.id, /^[a-f0-9]{32}$/);
  assert.equal(creator.name, 'Casey Creator');
  assert.equal((await call(`/submissions/${second}`, { session: owner })).submission.isPublic, true);
  const portfolio = await call(`/creators/${creator.id}`);
  assert.deepEqual(portfolio, { creator, templates: [listing], nextOffset: null });
  const issue={revision:second,category:'setup',note:'Setup instructions need a port.'};
  await call('/reports',{status:401});
  await post('/reports',stranger,{...issue,category:'invalid'},400);
  await post('/reports',stranger,issue,201);
  await post('/reports',stranger,issue,409);
  assert.equal((await call('/reports',{session:stranger})).reports.length,0);
  const [report]=(await call('/reports',{session:owner})).reports;
  const summary='/contributor-summary';
  await call(summary,{status:401});
  await call(summary+'?offset=-1',{session:owner,status:400});
  assert.deepEqual((await call(summary,{session:stranger})).items,[]);
  const mine=(await call(summary,{session:owner})).items;
  assert.ok(mine.some(x=>x.unresolved===1&&x.needsRetest));
  assert.ok(mine.every(x=>!('ownerId' in x)&&!('note' in x)));
  assert.equal(report.note,issue.note);
  assert.equal(report.reporter,undefined);
  await post('/reports/'+report.id+'/resolve',stranger,{},403);
  await post('/reports/'+report.id+'/resolve',reviewer,{});
  assert.ok((await call('/reports',{session:reviewer})).reports[0].resolvedAt);
  const published = await call(`/templates/${listing.id}/${second}/archive`, { download: true });
  assert.deepEqual(published.bytes, Buffer.from(bytes));
  assert.match(published.response.headers.get('Content-Disposition'), /^attachment;/);
  await post('/submissions', owner, metadata(), 409);

  const manifest = { ...fixtureManifest, version: '1.1.0' };
  const third = await draft(manifest);
  const updated = packageBytes(files, manifest);
  await filesFor(third, updated);
  assert.equal((await call(`/templates/${listing.id}`)).template.version, '1.0.0');
  assert.deepEqual((await call(`/creators/${creator.id}`)).templates, [listing]);
  async function visibility() {
    const { submissions } = await call('/submissions', { session: owner });
    return Object.fromEntries(submissions.map(({ id, isPublic }) => [id, isPublic]));
  }
  assert.deepEqual(await visibility(), { [first]: false, [second]: true, [third]: false });
  await post(`/submissions/${third}/review`, reviewer, { decision: 'approve',round:1, sha256: sha(updated), verified: true, quality: score(5) });
  const current = (await call(`/templates/${listing.id}`)).template;
  assert.equal(current.sha256, sha(updated));
  assert.equal(current.quality.total, 100);
  assert.equal(current.quality.factors.length, 14);
  assert.equal((await call(`/templates/${listing.id}/${second}`)).template.quality.total, 80);
  assert.deepEqual(current.creator, creator);
  assert.deepEqual(await visibility(), { [first]: false, [second]: false, [third]: true });
  assert.equal((await call(`/submissions/${second}`, { session: owner })).submission.isPublic, false);
  assert.equal((await call(`/creators/${creator.id}`)).templates[0].version, '1.1.0');
  const expectedAsset = await db.prepare('SELECT sha256 FROM community_assets WHERE submission_id=? AND slot=?').bind(third, 'archive').first();
  assert.equal(expectedAsset.sha256, sha(updated));
  const releases='/releases/'+listing.id;
  const retest='/retests/'+second;
  const evidence={sha256:sha(bytes),environment:'Linux',outcome:'passed'};
  await post(retest,stranger,evidence,403);
  await post(retest,reviewer,{...evidence,sha256:sha(updated)},409);
  await post(retest,reviewer,evidence);
  const tested=(await call(summary,{session:owner})).items.find(x=>x.id===second);
  assert.equal(tested.unresolved,0);
  assert.equal(tested.needsRetest,false);
  const revisions=(await call(releases)).releases;
  assert.deepEqual(revisions.map(r=>r.version),['1.1.0','1.0.0']);
  assert.equal(revisions[1].outcome,'passed');
  assert.equal(revisions[0].outcome,null);
  assert.deepEqual(Object.keys(revisions[1]).sort(),['current','environment','outcome','reviewedAt','revision','sha256','stack','testedAt','version']);
  await post(`/listings/${listing.id}/unlist`, reviewer);
  await call(releases,{status:404});
  await post(retest,reviewer,evidence,409);
  await call(`/templates/${listing.id}`, { status: 404 });
  await call(`/templates/${listing.id}/${second}/archive`, { status: 404 });
  await call(`/creators/${creator.id}`, { status: 404 });
  assert.deepEqual(await visibility(), { [first]: false, [second]: false, [third]: false });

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

test('the creator migration backfills separate public portfolios and paginates approved templates', async (t) => {
  const { worker, db, owner, reviewer } = await setup(t, { legacy: true });
  const call = client(worker);
  const ownerId = 'fixture-owner';
  const author = 'Casey Creator';
  function seedListing(title, time, { owner = ownerId, status = 'published', unlisted = false } = {}) {
    const listingId = randomUUID();
    const submissionId = randomUUID();
    const statements = [
      db.prepare('INSERT INTO community_listings(id, owner_id, slug, author) VALUES(?,?,?,?)')
        .bind(listingId, owner, `legacy-${time}`, author),
      db.prepare(`INSERT INTO community_submissions(id, listing_id, version, version_rank, title, description, category,
        screenshot_count, status, created_at, updated_at) VALUES(?,?,'1.0.0','000001000000000000',?,'Reviewed sample',
        'Retail',1,'pending',?,?)`).bind(submissionId, listingId, title, time, time),
    ];
    if (status === 'published') {
      statements.push(db.prepare("INSERT INTO community_assets(submission_id,slot,object_key,content_type,size,sha256) VALUES(?,'archive',?,'application/zip',1,?)")
        .bind(submissionId, `legacy/${submissionId}.zip`, 'b'.repeat(64)));
      statements.push(db.prepare("UPDATE community_submissions SET status='published' WHERE id=?").bind(submissionId));
      if (unlisted) statements.push(db.prepare('UPDATE community_listings SET unlisted=1 WHERE id=?').bind(listingId));
    }
    return { listingId, statements };
  }
  const published = Array.from({ length: 25 }, (_, index) => seedListing(`Retail starter ${index + 1}`, index + 1));
  const other = seedListing('Other storefront', 26, { owner: 'fixture-stranger' });
  const hidden = seedListing('Unlisted storefront', 27, { unlisted: true });
  const pending = seedListing('Pending storefront', 28, { status: 'pending' });
  await db.batch([...published, other, hidden, pending].flatMap(({ statements }) => statements));
  await applyMigration(db, '0004_community_creators.sql');
  await applyMigration(db, '0005_community_quality.sql');
    await applyMigration(db, '0011_submission_stack.sql');
    await applyMigration(db, '0012_submission_guide.sql');
    await applyMigration(db, '0013_review_history.sql');
    await applyMigration(db, '0014_template_reports.sql');
    await applyMigration(db, '0015_community_retests.sql');
    await applyMigration(db,'0020_creator_review.sql');

  const [first] = (await call('/templates?q=Retail starter')).templates;
  const [otherListing] = (await call('/templates?q=Other storefront')).templates;
  assert.match(first.creator.id, /^[a-f0-9]{32}$/);
  assert.match(otherListing.creator.id, /^[a-f0-9]{32}$/);
  assert.equal(first.creator.name, otherListing.creator.name);
  assert.notEqual(first.creator.id, otherListing.creator.id);
  assert.equal(first.author, author);
  const path = `/creators/${first.creator.id}`;
  const firstPage = await call(path);
  assert.deepEqual(Object.keys(firstPage).sort(), ['creator', 'nextOffset', 'templates']);
  assert.deepEqual(Object.keys(firstPage.creator).sort(), ['id', 'name']);
  assert.deepEqual(firstPage.creator, first.creator);
  assert.deepEqual(firstPage.templates.map(({ id }) => id), published.slice(1).reverse().map(({ listingId }) => listingId));
  assert.equal(firstPage.nextOffset, 24);
  for (const template of firstPage.templates) {
    assert.deepEqual(template.creator, first.creator);
    assert.deepEqual(Object.keys(template).sort(), [
      'archiveUrl', 'author', 'category', 'creator', 'demoUrl', 'description', 'guide', 'id', 'license',
      'quality', 'screenshots', 'sourceUrl', 'stack', 'title', 'version',
    ]);
  }
  const nextPage = await call(`${path}?offset=${firstPage.nextOffset}`);
  assert.deepEqual(nextPage.templates.map(({ id }) => id), [published[0].listingId]);
  assert.equal(nextPage.nextOffset, null);
  assert.deepEqual((await call(`/creators/${otherListing.creator.id}`)).templates, [otherListing]);
  await call(`${path}?offset=-1`, { status: 400 });
  await call('/creators/unknown', { status: 404 });
  for (const { listingId } of [hidden, pending]) await call(`/templates/${listingId}`, { status: 404 });

  const revision = await db.prepare('SELECT published_id AS id FROM community_listings WHERE id=?').bind(first.id).first();
  const existing = (await call(`/templates/${first.id}`)).template;
  assert.equal(existing.quality, null);
  const scorePath = `/submissions/${revision.id}/review`;
  const backfill = { decision: 'score_published', sha256: existing.sha256, verified: true, quality: score(3) };
  await call(scorePath, { session: owner, method: 'POST', data: backfill, status: 403 });
  await call(scorePath, { session: reviewer, method: 'POST', data: { ...backfill, sha256: 'f'.repeat(64) }, status: 409 });
  await call(scorePath, { session: reviewer, method: 'POST', data: backfill });
  await call(scorePath, { session: reviewer, method: 'POST', data: backfill, status: 409 });
  assert.equal((await call(`/templates/${first.id}`)).template.quality.total, 60);

  await call(`/listings/${first.id}/unlist`, { session: reviewer, method: 'POST' });
  const remaining = await call(path);
  assert.equal(remaining.templates.some(({ id }) => id === first.id), false);
  assert.deepEqual(remaining.creator, firstPage.creator);
});

test('a contributor shares an approved template and an anonymous visitor opens its creator portfolio', { timeout: 60_000 }, async (t) => {
  const { worker, owner, reviewer } = await setup(t);
  const files = await project();
  const uploaded = packageBytes(files);
  const { chromium } = await import('../site/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const fileTypes = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
  const pagesPrefix = '/ai-starter-kits';

  async function pageFor(session, { blockClipboard = false } = {}) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    if (blockClipboard) await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('Clipboard is unavailable in this fixture.')) },
      });
    });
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
        if (!path.startsWith(`${pagesPrefix}/`)) { await route.abort(); return; }
        const sitePath = path.slice(pagesPrefix.length);
        const file = sitePath === '/community/' ? 'community/index.html' : sitePath.slice(1);
        if (!/^(index\.html|community\/index\.html|assets\/[a-z0-9_.-]+)$/i.test(file)) { await route.abort(); return; }
        await route.fulfill({ body: await readFile(new URL(`../site-dist/${file}`, import.meta.url)),
          contentType: fileTypes[file.split('.').at(-1)] ?? 'application/octet-stream' });
      }
    });
    await page.goto(`${origin}${pagesPrefix}/community/`);
    return page;
  }

  const contributor = await pageFor(owner);
  const maintainer = await pageFor(reviewer);
  async function submit() {
    await contributor.getByRole('button', { name: 'Submit a template', exact: true }).click();
    await contributor.getByLabel('Template name').fill(metadata().title);
    await contributor.getByLabel('Description').fill(metadata().description);
    await contributor.getByLabel('Category').selectOption('Retail');
    await contributor.getByLabel('Live demo URL').fill(metadata().demoUrl);
    await contributor.getByLabel('Source URL').fill(metadata().sourceUrl);
    await contributor.getByLabel('Setup and run commands').fill('npm ci && npm start');
    await contributor.getByLabel('Example workflow').fill('Create an order and check its total.');
    await contributor.getByLabel('Test command').fill('npm test');
    await contributor.getByLabel('First AI task').fill('Add a receipt with the order total.');
    await contributor.getByRole('button',{name:'Choose stack and files'}).click();
    await contributor.locator('[name=stack][value=React]').check();
    await contributor.getByLabel('Project ZIP').setInputFiles({ name: 'project.zip', mimeType: 'application/zip', buffer: Buffer.from(uploaded) });
    await contributor.getByLabel('Screenshots').setInputFiles({ name: 'preview.png', mimeType: 'image/png', buffer: screenshot });
    await contributor.getByLabel('I can publish this project', { exact: false }).check();
    await contributor.getByRole('button', { name: 'Preview submission' }).click();
    await contributor.getByRole('button',{name:'Edit submission'}).click();
    await contributor.getByRole('button',{name:'Preview submission'}).click();
    await contributor.getByRole('button', { name: 'Submit for review' }).click();
    await contributor.getByText('Template submitted for review.').waitFor();
  }
  async function review() {
    await maintainer.getByRole('button', { name: 'Admin queue' }).click();
    await maintainer.getByRole('button', { name: 'Community retail pilot · v1.0.0' }).click();
  }
  await submit();
  await review();
  await maintainer.getByText('Add review issue').click();
  await maintainer.getByLabel('Problem',{exact:true}).fill('Unclear setup');
  await maintainer.getByLabel('Expected result',{exact:true}).fill('Describe the operator example');
  await maintainer.getByLabel('Review feedback').fill('Add an operator example.');
  await maintainer.getByRole('button', { name: 'Request changes' }).click();
  await maintainer.getByText('Feedback sent to the creator.').waitFor();
  await contributor.getByRole('button', { name: 'My submissions' }).click();
  await contributor.getByRole('button', { name: 'Community retail pilot · v1.0.0' }).click();
  await contributor.getByText('Add an operator example.').waitFor();
  await contributor.getByLabel(/Functionality.*Blocking/).check();
  await contributor.getByText('Copy correction prompt').waitFor();
  assert.ok((await contributor.locator('.creator21 pre').innerText()).includes('Unclear setup'));
  assert.ok(await contributor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await contributor.getByRole('button',{name:'Revise submission'}).click();
  await contributor.getByLabel('Example workflow').fill('Place an order, then check the order total in the operator view.');
  await contributor.getByRole('button',{name:'Choose stack and files'}).click();
  await contributor.getByRole('button',{name:'Preview submission'}).click();
  await contributor.getByLabel('Response to Unclear setup').fill('Updated workflow');
  await contributor.getByRole('button',{name:'Submit for review'}).click();
  await contributor.getByText('Template submitted for review.').waitFor();
  await review();
  await maintainer.getByLabel('Confirm fix for Unclear setup').check();
  await maintainer.getByLabel('Verified ZIP checksum').fill(sha(uploaded));
  await maintainer.getByLabel('I checked the archive', { exact: false }).check();
  await maintainer.getByLabel('Tested configuration', { exact: true }).fill('Fixture Docker Compose');
  for (const { label } of qualityRubric) {
    await maintainer.getByLabel(`${label} rating`, { exact: true }).selectOption('4');
    await maintainer.getByLabel(`${label} evidence`, { exact: true }).fill('Fixture evidence.');
  }
  await maintainer.getByRole('button', { name: 'Approve and publish' }).click();
  await maintainer.getByText('Template and quality score published.').waitFor();
  const [listing] = (await client(worker)('/templates')).templates;
  const communityUrl = `${origin}${pagesPrefix}/community/`;
  const templateUrl = `${communityUrl}?template=${listing.id}`;
  assert.match(listing.guide.example, /operator view/);
  const portfolioUrl = `${communityUrl}?creator=${listing.creator.id}`;

  await contributor.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await contributor.getByRole('button', { name: 'My submissions' }).click();
  await contributor.getByRole('link', { name: 'View public template', exact: true }).waitFor();
  assert.equal(await contributor.getByRole('link', { name: 'View public template', exact: true }).getAttribute('href'), templateUrl);
  await contributor.getByRole('button', { name: 'Copy template link', exact: true }).click();
  await contributor.getByText('Link copied.', { exact: true }).waitFor();
  assert.equal(await contributor.evaluate(() => navigator.clipboard.readText()), templateUrl);
  await contributor.getByRole('button', { name: 'Submit update' }).click();
  assert.equal(await contributor.getByLabel('Template name').inputValue(), 'Community retail pilot');
  await contributor.getByText(/use a version newer than/).waitFor();

  const visitor = await pageFor(undefined, { blockClipboard: true });
  assert.equal(await visitor.getByRole('button', { name: 'Submit update' }).count(), 0);
  await visitor.getByRole('link', { name: /Casey Creator/ }).click();
  await visitor.getByRole('heading', { name: /Casey Creator/ }).waitFor();
  assert.equal(visitor.url(), portfolioUrl);
  await visitor.getByRole('button', { name: 'Copy portfolio link', exact: true }).click();
  const sharingField = visitor.getByLabel('Link to share', { exact: true });
  await sharingField.waitFor();
  assert.equal(await sharingField.inputValue(), portfolioUrl);
  assert.equal(await sharingField.evaluate((input) => input.readOnly), true);
  await visitor.reload();
  await visitor.getByRole('heading', { name: /Casey Creator/ }).waitFor();
  await visitor.getByRole('link', { name: 'Community retail pilot', exact: true }).click();
  assert.equal(visitor.url(), templateUrl);
  await visitor.getByRole('link', { name: /Open live demo/ }).waitFor();
  assert.equal(await visitor.getByText('View breakdown', { exact: true }).count(), 0);
  await visitor.getByText('Quality score · 80/100', { exact: true }).waitFor();
  assert.equal(await visitor.getByText('Scalability', { exact: true }).count(), 0);
  assert.equal(await visitor.getByRole('link', { name: /Open live demo/ }).getAttribute('href'), metadata().demoUrl);
  assert.equal(await visitor.getByRole('link', { name: /View source/ }).getAttribute('href'), metadata().sourceUrl);
  const [download] = await Promise.all([
    visitor.waitForEvent('download'), visitor.getByRole('link', { name: 'Download ZIP', exact: true }).click(),
  ]);
  assert.deepEqual(await readFile(await download.path()), Buffer.from(uploaded));
  await visitor.goBack();
  await visitor.getByRole('heading', { name: /Casey Creator/ }).waitFor();
  assert.equal(visitor.url(), portfolioUrl);
  assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('the loopback Community preview signs in with sample roles and signs out', { timeout: 60_000 }, async (t) => {
  const preview = await startCommunityPreview({ port: await availablePort() });
  t.after(() => preview.close());
  const { origin } = preview;
  const session = `${origin}/api/v1/community-preview/session`;
  assert.equal((await fetch(session, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://outside.test' },
    body: JSON.stringify({ role: 'admin' }) })).status, 403);
  assert.equal((await fetch(`${origin}/api/auth/sign-in/social`, { method: 'POST' })).status, 503);

  const { chromium } = await import('../site/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${origin}/?view=community`);
  await page.getByRole('link', { name: 'Alder & Orbit sample storefront' }).waitFor();
  const contributor = page.getByRole('button', { name: 'User', exact: true });
  const maintainer = page.getByRole('button', { name: 'Admin', exact: true });
  const queue = page.getByRole('button', { name: 'Admin queue' });
  const signOut = page.getByRole('button', { name: 'Sign out' });
  await contributor.click();
  await page.getByRole('button', { name: 'Submit a template' }).waitFor();
  assert.equal(await queue.count(), 0);
  assert.equal((await page.request.get(`${origin}/api/v1/community/queue`)).status(), 403);
  await signOut.click();
  await maintainer.click();
  await queue.click();
  await page.getByRole('heading', { name: 'Admin review' }).waitFor();
  await signOut.click();
  await contributor.waitFor();
  assert.equal((await page.request.get(`${origin}/api/v1/community/queue`)).status(), 401);
  assert.equal(await page.getByRole('button', { name: 'Sign in with GitHub to contribute' }).count(), 0);
  assert.equal(new URL(page.url()).origin, origin);
});


test('developer dashboard saves progress, exports a focused task and isolates collections',{timeout:60000},async t=>{
 const preview=await startCommunityPreview({port:await availablePort()});
 const {chromium}=await import('../site/node_modules/playwright/index.mjs');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(async()=>{await browser.close();await preview.close()});
 const page=await browser.newPage({viewport:{width:375,height:825}});
 page.setDefaultTimeout(10000);
 const origin=preview.origin;
 await page.goto(origin+'/login/');
 await page.getByText('User',{exact:true}).click();
 await page.getByText('My projects',{exact:true}).waitFor();
 const draft={schemaVersion:1,configuration:'tracker-local',brief:'Track issues',tasks:[{text:'Add weekly totals',checks:['Check totals']}]};
 const response=await page.request.post(origin+'/api/v1/projects',{headers:{Origin:origin},data:{title:'Campus kit',draft}});
 assert.equal(response.status(),201);
 await page.reload();
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await click('Continue with AI');
 await page.getByText('Download focused handoff').waitFor();
 await click('Mark next task done');
 await page.getByText(/1 of 1 tasks/).waitFor();
 await page.reload();
 await page.getByText(/1 of 1 tasks/).waitFor();
 await page.getByText('Manage project and history').click();
 await click('Archive');
 await page.getByText('No projects in this view.').waitFor();
 await page.getByText('Show archived projects').click();
 await page.getByText(/1 of 1 tasks/).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const other=await browser.newPage();
 await other.goto(origin+'/login/');
 await other.getByText('Admin',{exact:true}).click();
 await other.getByText('No projects in this view.').waitFor();
 assert.deepEqual((await (await other.request.get(origin+'/api/v1/collections')).json()).items,{});
});


test('repository preview disables direct uploads and checks maintainer roles',{timeout:60000},async t=>{
 const preview=await startCommunityPreview({port:await availablePort(),repositories:true});
 const {chromium}=await import('../site/node_modules/playwright/index.mjs');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(async()=>{await browser.close();await preview.close()});
 const page=await browser.newPage();
 page.setDefaultTimeout(9000);
 await page.goto(preview.origin+'/community/');
 await page.getByText(/Local preview .* Test accounts and temporary data/).waitFor();
 await page.getByText('Community repositories',{exact:true}).waitFor();
 await page.getByText('Sign in to submit your work').click();
 await page.getByText('User',{exact:true}).click();
 await page.getByText('Submit repository',{exact:true}).click();
 await page.getByLabel('GitHub URL').waitFor();
 assert.equal(await page.locator('input[type=file]').count(),0);
 assert.equal((await page.request.get(preview.origin+'/api/v1/community/repositories?view=queue')).status(),403);
 assert.equal((await page.request.post(preview.origin+'/api/v1/community/submissions',{data:{}})).status(),404);
 assert.equal(await page.locator('header a[href$="/open/"]').count(),1);
 // Exercise the author controls without posting a real commit to GitHub.
 const listing={id:'fixture',repo:'sample/portfolio',creator:'creator',sha:'a'.repeat(40),
   revision:2,status:'published',requests:3,data:{title:'Portfolio',domain:'Design',screenshot:'preview.png'}};
 let submitted;
 await page.route('**/api/v1/community/repositories?*',route=>{
   const request=route.request();
   const query=new URL(request.url()).searchParams;
   if(request.method()==='POST'){
     submitted={id:query.get('id'),...request.postDataJSON()};
     return route.fulfill({status:201,json:{id:listing.id}});
   }
   return route.fulfill({json:{entries:[listing],more:false,reviewer:false}});
 });
 await page.getByRole('button',{name:'Published',exact:true}).click();
 await page.getByRole('heading',{name:'Portfolio',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Submit update'}).count(),0);
 await page.getByRole('button',{name:'My templates'}).click();
 await page.getByRole('button',{name:'Submit update'}).click();
 assert.equal(await page.getByLabel('GitHub URL').isEditable(),false);
 await page.getByLabel('Full commit SHA').fill('f'.repeat(40));
 await page.getByLabel(/I have rights/).check();
 await page.getByRole('button',{name:'Submit for review'}).click();
 await page.getByText('Sent for review.').waitFor();
 assert.deepEqual(submitted,{id:listing.id,repository:'https://github.com/'+listing.repo,sha:'f'.repeat(40),revision:2,rights:true});
 const reviewer=await browser.newPage({viewport:{width:390,height:844}});
 reviewer.setDefaultTimeout(10000);
 await reviewer.goto(preview.origin+'/community/');
 await reviewer.getByText('Sign in to submit your work').click();
 await reviewer.getByText('Admin',{exact:true}).click();
 await reviewer.getByText('Review repositories').click();
 await reviewer.getByText('The review queue is empty.').waitFor();
 assert.equal((await reviewer.request.get(preview.origin+'/api/v1/community/repositories?view=queue')).status(),200);
 assert.equal((await page.request.get(preview.origin+'/api/v1/community/repositories?view=queue')).status(),403);
 assert.ok(await reviewer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});


import {localCredentials} from './oauth-preview.mjs';
test('local OAuth origin is separate from sample accounts',async t=>{
 const callback='http://localhost:4182/api/auth/callback/google';
 const web={client_id:'fixture.apps.googleusercontent.com',client_secret:'fixture',redirect_uris:[callback]};
 assert.throws(()=>localCredentials({...web,redirect_uris:[]}));
 assert.throws(()=>localCredentials({...web,redirect_uris:[callback,'https://example.org/login']}));
 assert.throws(()=>localCredentials({...web,client_secret:' '}));
 assert.throws(()=>localCredentials(web,{LOCAL_GITHUB_CLIENT_ID:'incomplete'}));
 const port=await availablePort();
 const preview=await startCommunityPreview({port,repositories:true,oauth:localCredentials(web)});
 t.after(()=>preview.close());
 const post=(path,body)=>fetch(preview.origin+path,{method:'POST',headers:{origin:preview.origin,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post('/api/v1/community-preview/session',{role:'admin'})).status,404);
 const status=await (await fetch(preview.origin+'/api/v1/status')).json();
 assert.deepEqual(status.providers,['google']);assert.equal(status.demo,false);
 const start=await post('/api/auth/sign-in/social',{provider:'google',callbackURL:preview.origin+'/login/',errorCallbackURL:preview.origin+'/login/?failed=1',disableRedirect:true});
 const {url}=await start.json();
 const state=new URL(url).searchParams.get('state');
 const cookie=start.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const cancelled=await fetch(preview.origin+'/api/auth/callback/google?'+new URLSearchParams({state,error:'access_denied'}),{headers:{cookie},redirect:'manual'});
 assert.equal(cancelled.status,302);
 assert.equal(new URL(cancelled.headers.get('location')).searchParams.get('failed'),'1');
 assert.equal(new URL(url).searchParams.get('redirect_uri'),preview.origin+'/api/auth/callback/google');
});

test('mobile login separates Google from the User and Admin sample accounts', {timeout:45000},async t=>{
 const preview=await startCommunityPreview({port:await availablePort(),repositories:true});
 t.after(()=>preview.close());
 const {chromium}=await import('../site/node_modules/playwright/index.mjs');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const ids=new Set();
 for(const label of ['User','Admin']){
   const role=label.toLowerCase();
   const page=await browser.newPage({viewport:{width:360,height:820}});
   page.setDefaultTimeout(8000);
   await page.goto(preview.origin+'/login/');
   const roles=page.getByRole('region',{name:'Local test accounts'});
   await roles.waitFor();
   assert.deepEqual(await roles.getByRole('button').allInnerTexts(),['User','Admin']);
   const google=page.getByRole('button',{name:'Continue with Google'});
   assert.ok(await google.isDisabled());
   assert.ok((await google.boundingBox()).y<(await roles.boundingBox()).y);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await roles.getByRole('button',{name:label,exact:true}).click();
   await page.getByText('My projects',{exact:true}).waitFor();
   const session=await (await page.request.get(preview.origin+'/api/auth/get-session')).json();
   assert.equal(session.user.id,'sample-'+role);
   assert.equal(session.user.name,'Sample '+role);
   ids.add(session.user.id);
   await page.close();
 }
 assert.equal(ids.size,2);
});
