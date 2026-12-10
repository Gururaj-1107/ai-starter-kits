import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

assert.ok(process.argv[2], 'Usage: node site/workspace.staging.mjs https://STAGING_ORIGIN/');
const target = new URL(process.argv[2]);
assert.equal(target.protocol, 'https:', 'Pass the HTTPS staging origin.');
assert.equal(target.href, `${target.origin}/`, 'Use the staging origin without a path or query.');
const browser = await chromium.launch({ headless: false, channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
const title = `Staging smoke ${randomUUID().slice(0, 8)}`;
const firstBrief = 'Synthetic staging draft, revision one.';
const nextBrief = 'Synthetic staging draft, revision two.';
let owner;
let project;

async function signIn(instructions) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(target.href);
  await page.getByRole('button', { name: 'Saved projects', exact: true }).click();
  console.log(instructions);
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  try {
    await page.getByRole('button', { name: 'Save current draft', exact: true }).waitFor({ timeout: 300_000 });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    const { origin, pathname } = new URL(page.url());
    throw new Error(`GitHub sign-in did not finish. Browser stopped at ${origin}${pathname}. See the manual smoke in docs/WORKER.md.`);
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

async function save(page, label) {
  const [response] = await Promise.all([
    page.waitForResponse((item) => item.url().startsWith(endpoint()) && ['POST', 'PUT'].includes(item.request().method())),
    page.getByRole('button', { name: label, exact: true }).click(),
  ]);
  assert.equal(response.status(), label === 'Save current draft' ? 201 : 200);
  return response.json();
}

try {
  owner = await signIn('In the first window, sign in with the staging owner test account.');
  await owner.page.getByRole('textbox', { name: 'Project brief', exact: true }).fill(firstBrief);
  await owner.page.getByRole('textbox', { name: 'Project name' }).fill(title);
  project = await save(owner.page, 'Save current draft');
  assert.equal(project.version, 1);

  const isolated = await signIn('In the second window, sign in with a DIFFERENT staging test account.');
  assert.notEqual(isolated.userId, owner.userId, 'The privacy check requires two different users.');
  assert.equal((await isolated.page.request.get(endpoint(`/${project.id}`))).status(), 404);
  assert.equal((await isolated.page.request.get(endpoint(`/${project.id}/versions`))).status(), 404);
  await isolated.context.close();

  const secondDevice = await signIn('In the third window, sign in with the same staging owner test account used first.');
  assert.equal(secondDevice.userId, owner.userId, 'The sync check requires the same owner in a new browser context.');
  await secondDevice.page.getByRole('button', { name: `Open ${title} · v1`, exact: true }).click();
  const brief = secondDevice.page.getByRole('textbox', { name: 'Project brief', exact: true });
  await secondDevice.page.waitForFunction((expected) => document.querySelector('#brief')?.value === expected, firstBrief);
  assert.equal(await brief.inputValue(), firstBrief);
  await brief.fill(nextBrief);
  assert.equal((await save(secondDevice.page, 'Save current draft as a new version')).version, 2);

  const saved = await owner.page.request.get(endpoint(`/${project.id}`));
  assert.equal((await saved.json()).draft.brief, nextBrief);
  const [restore] = await Promise.all([
    secondDevice.page.waitForResponse((item) => item.url() === endpoint(`/${project.id}/restore`) && item.request().method() === 'POST'),
    secondDevice.page.getByRole('button', { name: 'Restore v1', exact: true }).click(),
  ]);
  assert.equal(restore.status(), 200);
  const revision = await restore.json();
  assert.equal(revision.version, 3);
  assert.equal(revision.draft.brief, firstBrief);
  const [signOut] = await Promise.all([
    secondDevice.page.waitForResponse((item) => new URL(item.url()).pathname === '/api/auth/sign-out'),
    secondDevice.page.getByRole('button', { name: 'Sign out', exact: true }).click(),
  ]);
  assert.equal(signOut.status(), 200);
  await secondDevice.page.getByRole('button', { name: 'Sign in with GitHub' }).waitFor();
  assert.equal((await secondDevice.page.request.get(endpoint())).status(), 401);
  assert.equal((await owner.page.request.get(endpoint())).status(), 200);
  console.log('Hosted GitHub sign-in, owner isolation, cross-session drafts, revision restore, and sign-out passed.');
} finally {
  try {
    if (owner && project) {
      const removed = await owner.page.request.delete(endpoint(`/${project.id}`), { headers: { Origin: target.origin } });
      assert.equal(removed.status(), 200, `Remove synthetic project ${project.id} from the staging account.`);
      assert.equal((await owner.page.request.get(endpoint(`/${project.id}/versions`))).status(), 404);
    }
  } finally { await browser.close(); }
}
