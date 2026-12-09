import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { availablePort } from '../tests/tracker-harness.mjs';

test('browser ranks both starters, explains compatibility, and downloads matching projects', { timeout: 45_000 }, async (t) => {
  let origin = process.env.PUBLIC_SITE_URL;
  if (!origin) {
    const port = await availablePort();
    origin = `http://127.0.0.1:${port}/`;
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--config', 'site/vite.config.mjs',
      '--host', '127.0.0.1', '--port', String(port), '--strictPort']);
    t.after(async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    });
    for (let attempt = 0; attempt < 40; attempt++) {
      assert.equal(child.exitCode, null, 'Site preview exited before responding');
      if (await fetch(origin).then((response) => response.ok).catch(() => false)) break;
      await setTimeout(250);
    }
  }

  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== new URL(origin).origin) externalRequests.push(request.url());
  });
  await page.goto(origin);

  async function find(brief, expected, path) {
    await page.getByLabel('Project brief').fill(brief);
    await page.getByRole('button', { name: 'Find starters' }).click();
    const card = page.getByRole('button', { name: expected });
    assert.match(await card.innerText(), /Recommended/);
    await card.click();
    assert.equal(await page.getByRole('option', { name: 'Docker Compose (incompatible)' }).isDisabled(), true);
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), `${path}.zip`);
    const entries = unzipSync(await readFile(await download.path()));
    assert.equal(JSON.parse(strFromU8(entries['project.json'])).configuration, path);
    assert.ok(entries['README.md']);
    assert.match(strFromU8(entries['AGENTS.md']), /Working capabilities/);
    assert.ok(!Object.keys(entries).some((name) => name.startsWith('prompts/')));
    assert.ok(!entries['.env']);
  }

  await find('A checklist and task tracker for my team', /Task Tracker/, 'tracker-local');
  await page.getByLabel('Authentication').selectOption({ label: 'Better Auth' });
  await page.getByLabel('Deployment').selectOption({ label: 'Docker Compose' });
  assert.equal(await page.getByRole('option', { name: 'None (incompatible)' }).isDisabled(), true);
  await find('A campus knowledge base and help desk', /Help Desk.*Seeded/i, 'help-desk-local');
  await page.getByLabel('Chatbot').selectOption({ label: 'Article Q&A' });
  await page.getByLabel('Deployment').selectOption({ label: 'Docker Compose' });
  assert.equal(await page.getByRole('option', { name: 'None (incompatible)' }).isDisabled(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  const review = page.getByText('Review AI handoff', { exact: true });
  await review.focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Relevant area').selectOption('article-answers');
  await page.getByLabel('Remaining task').fill('Add article links to matched answers.');
  await page.getByLabel('Acceptance checks (optional, one per line)').fill('Matches link to the source article.');
  await page.getByRole('button', { name: 'Add reviewed task' }).click();
  await page.getByRole('button', { name: 'Estimate input tokens' }).click();
  await page.getByText(/handoff input tokens/).waitFor();
  const [handoff] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click(),
  ]);
  const handoffFiles = unzipSync(await readFile(await handoff.path()));
  const delta = strFromU8(handoffFiles['prompts/task-1.md']);
  assert.match(delta, /Add article links to matched answers/);
  assert.match(delta, /Matches link to the source article/);
  assert.match(delta, /help-desk\/chatbot\.mjs/);
  assert.doesNotMatch(delta, /A campus knowledge base/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const benchmark = await page.request.get(new URL(await page.getByRole('link', { name: 'Offline benchmark results' }).getAttribute('href'), origin).href);
  assert.equal(benchmark.status(), 200);
  assert.equal((await benchmark.json()).encoding, 'o200k_base');
  await page.getByRole('searchbox', { name: 'Search starters' }).fill('unrelated');
  await page.getByText('No starters match this search.').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
});
