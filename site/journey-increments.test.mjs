import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { availablePort, request, waitForTracker } from '../tests/tracker-harness.mjs';
import { archiveProject } from './archive.mjs';
import { inspectArchive } from './project-import.mjs';
import { addPrintWeek, addRowSearch, scratchCsv, scratchStudy } from './journey-increments.mjs';

const catalog = createCatalog(JSON.parse(await readFile('catalog/catalog.json', 'utf8')));

async function startExport(t, configuration, extend) {
  const { template } = catalog.resolve(configuration);
  const paths = sourcePaths(catalog, template.id);
  const sources = Object.fromEntries(await Promise.all(paths.map(async (path) => [path, await readFile(path, 'utf8')])));
  const composed = composeProject(catalog, sources, configuration);
  extend(composed);
  const contents = inspectArchive(archiveProject(composed));
  const cwd = await mkdtemp(join(tmpdir(), 'starter-journey-'));
  let child;
  t.after(async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    await rm(cwd, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
  });
  await Promise.all([...contents].map(async ([path, bytes]) => {
    const output = join(cwd, path);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, bytes);
  }));
  assert.ok(process.env.npm_execpath, 'Run through npm run test:increments.');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  for (const args of [['ci', '--no-fund'], ['run', 'build']]) {
    execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, env, stdio: 'pipe', timeout: 90000 });
  }
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [`${template.id}/server.mjs`], {
    cwd, env: { ...env, PORT: String(port), DATABASE_PATH: join(cwd, 'fixture.sqlite') },
  });
  let errors = '';
  child.stderr.on('data', (chunk) => { errors += chunk; });
  await waitForTracker(origin, () => assert.equal(child.exitCode, null, errors));
  return origin;
}

async function startScratch(t, html) {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function browserFor(t) {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  return browser;
}

async function checkPrint(page, origin) {
  await page.addInitScript(() => { window.print = () => { window.printRequested = true; }; });
  await page.goto(origin);
  await page.getByLabel('Week containing').fill('2030-01-07');
  await page.getByRole('button', { name: 'Print selected week' }).click();
  assert.equal(await page.evaluate(() => window.printRequested), true);
  await page.emulateMedia({ media: 'print' });
  const print = page.getByRole('complementary', { name: 'Weekly print view' })
    .or(page.getByRole('region', { name: 'Weekly print view' }));
  await print.getByRole('heading', { name: 'Week of 2030-01-07' }).waitFor();
  await print.getByText('Algebra revision', { exact: false }).waitFor();
  await print.getByText('45 min planned · 45 min completed', { exact: true }).waitFor();
  assert.equal(await page.getByText('Biology experiment', { exact: false }).filter({ visible: true }).count(), 0);
  const screenControl = page.getByLabel('Week containing');
  assert.equal(await screenControl.isVisible(), false);
}

test('Study Planner export and scratch both print only the selected week and its totals', { timeout: 150000 }, async (t) => {
  const origin = await startExport(t, 'study-planner-local', addPrintWeek);
  const dates = ['2030-01-07', '2030-01-14'];
  for (const [index, title] of ['Algebra revision', 'Biology experiment'].entries()) {
    const onDate = dates[index];
    const { data: assignment } = await request(origin, 'assignments', { method: 'POST', status: 201, body: { title, dueOn: onDate } });
    const { data: session } = await request(origin, 'sessions', { method: 'POST', status: 201,
      body: { assignmentId: assignment.id, onDate, minutes: index ? 30 : 45 } });
    if (index === 0) await request(origin, `sessions/${session.id}`, { method: 'PATCH', body: { completed: true } });
  }
  const scratch = await startScratch(t, scratchStudy);
  const browser = await browserFor(t);
  await checkPrint(await browser.newPage(), origin);
  await checkPrint(await browser.newPage(), scratch);
});

async function checkSearch(page, mixedUrl, cleanUrl, prepareClean = async () => {}) {
  await page.goto(mixedUrl);
  const field = page.getByRole('searchbox', { name: 'Search rows' });
  const flagged = page.getByRole('checkbox', { name: 'Show flagged rows only' });
  const row = (name) => page.getByRole('row').filter({ hasText: name });
  await field.fill('  aVeRy  ');
  await row('Avery').waitFor();
  assert.equal(await row('Robin').count(), 0);
  await flagged.check();
  assert.equal(await row('Avery').count(), 0);
  await field.fill('ROBIN');
  await row('Robin').waitFor();

  await prepareClean();
  await page.goto(cleanUrl);
  await field.fill('support');
  await row('Robin').waitFor();
  assert.equal(await row('Avery').count(), 0);
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('link', { name: 'Download cleaned CSV' }).click(),
  ]);
  const csv = await readFile(await download.path(), 'utf8');
  assert.match(csv, /"Robin","Support"/);
  assert.match(csv, /"Avery","Design"/);
}

test('CSV Review export and scratch both combine row search with flags and preserve the download', { timeout: 150000 }, async (t) => {
  const origin = await startExport(t, 'csv-review-local', addRowSearch);
  const scratch = await startScratch(t, scratchCsv);
  const browser = await browserFor(t);
  const save = (csv) => request(origin, 'dataset', { method: 'PUT', body: { csv } });
  await save('Name,Team\nRobin,\nAvery,Design\n');
  await checkSearch(await browser.newPage({ acceptDownloads: true }), origin, origin, () => save('Name,Team\nRobin,Support\nAvery,Design\n'));
  await checkSearch(await browser.newPage({ acceptDownloads: true }), scratch, `${scratch}/?clean`);
});
