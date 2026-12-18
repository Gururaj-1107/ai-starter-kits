import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

assert.ok(process.argv[2], 'Usage: node site/workspace.staging.mjs https://STAGING_ORIGIN/');
const target = new URL(process.argv[2]);
const sample=target.protocol==='http:'&&target.hostname==='127.0.0.1';
assert.ok(sample||target.protocol==='https:', 'Pass the HTTPS staging or loopback preview origin.');
const provider=process.argv[3]||'GitHub';
assert.ok(['GitHub','Google'].includes(provider));
const signInName=sample?'User':'Continue with '+provider;
assert.equal(target.href, `${target.origin}/`, 'Use the staging origin without a path or query.');
const browser = await chromium.launch({ headless: sample, channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
const title = `Staging smoke ${randomUUID().slice(0, 8)}`;
const firstBrief = 'Synthetic staging draft, revision one.';
const nextBrief = 'Synthetic staging draft, revision two.';
let owner;
let project;

async function signIn(instructions, other=false) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(new URL('/saved/',target).href);
  if(!sample)console.log(instructions);
  await page.getByRole('button',{name:sample&&other?'Admin':signInName,exact:true}).click();
  try {
    await page.getByRole('button', { name: 'Save current draft', exact: true }).waitFor({ timeout: 300_000 });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    const { origin, pathname } = new URL(page.url());
    throw new Error(`Sign-in did not finish. Browser stopped at ${origin}${pathname}. See the manual smoke in docs/WORKER.md.`);
  }
  const response = await page.request.get(new URL('/api/auth/get-session', target).href);
  assert.equal(response.status(), 200);
  const session = await response.json();
  assert.ok(session.user?.id);
  return { context, page, userId: session.user.id };
}

function endpoint(path = '') {
  return new URL(`/api/v1/projects${path}`, target).href;
}

async function save(page,brief,version){
  const data={title,draft:{schemaVersion:1,configuration:'tracker-local',brief,tasks:[]}};
  if(version)data.version=version;
  const response=await page.request.fetch(endpoint(version?'/'+project.id:''),{
    method:version?'PUT':'POST',data,headers:{Origin:target.origin}
  });
  assert.equal(response.status(),version?200:201);
  return response.json();
}

try {
  owner = await signIn('In the first window, sign in with the staging owner test account.');
  project=await save(owner.page,firstBrief);
  assert.equal(project.version, 1);

  const isolated = await signIn('In the second window, sign in with a DIFFERENT staging test account.',true);
  assert.notEqual(isolated.userId, owner.userId, 'The privacy check requires two different users.');
  assert.equal((await isolated.page.request.get(endpoint(`/${project.id}`))).status(), 404);
  assert.equal((await isolated.page.request.get(endpoint(`/${project.id}/versions`))).status(), 404);
  await isolated.context.close();

  const secondDevice = await signIn('In the third window, sign in with the same staging owner test account used first.');
  assert.equal(secondDevice.userId, owner.userId, 'The sync check requires the same owner in a new browser context.');
  const path='/'+project.id;
  const reopened=await secondDevice.page.request.get(endpoint(path));
  assert.equal((await reopened.json()).draft.brief,firstBrief);
  assert.equal((await save(secondDevice.page,nextBrief,1)).version,2);
  const saved=await owner.page.request.get(endpoint(path));
  assert.equal((await saved.json()).draft.brief,nextBrief);
  const restore=await secondDevice.page.request.post(endpoint(path+'/restore'),{
    headers:{Origin:target.origin},data:{version:2,restoreVersion:1}
  });
  assert.equal(restore.status(),200);
  const revision = await restore.json();
  assert.equal(revision.version, 3);
  assert.equal(revision.draft.brief, firstBrief);
  await secondDevice.page.getByLabel('Profile', {exact:true}).click();
  const [signOut] = await Promise.all([
    secondDevice.page.waitForResponse((item) => new URL(item.url()).pathname === '/api/auth/sign-out'),
    secondDevice.page.getByRole('button', { name: 'Sign out', exact: true }).click(),
  ]);
  assert.equal(signOut.status(), 200);
  await secondDevice.page.getByRole('button', { name: signInName }).waitFor();
  assert.equal((await secondDevice.page.request.get(endpoint())).status(), 401);
  assert.equal((await owner.page.request.get(endpoint())).status(), 200);
  console.log((sample?'Loopback':provider)+' sign-in, owner isolation, cross-session drafts, revision restore, and sign-out passed.');
} finally {
  try {
    if (owner && project) {
      const removed = await owner.page.request.delete(endpoint(`/${project.id}`), { headers: { Origin: target.origin } });
      assert.equal(removed.status(), 200, `Remove synthetic project ${project.id} from the staging account.`);
      assert.equal((await owner.page.request.get(endpoint(`/${project.id}/versions`))).status(), 404);
    }
  } finally { await browser.close(); }
}
