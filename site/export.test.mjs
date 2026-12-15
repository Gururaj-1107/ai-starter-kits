import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { isSafeProjectPath } from '../catalog/schema.mjs';
import { availablePort, checkAccountIsolation, newSecret, request, waitForTracker } from '../tests/tracker-harness.mjs';
import { checkApprovalPersistence, checkApprovalWorkflow } from '../tests/approval-harness.mjs';
import { verifyOperations } from '../tests/ops-harness.mjs';
import { archiveProject } from './archive.mjs';
import { inspectCommunityPackage } from '../community/package.mjs';
import { describeBaseline } from './project-version.mjs';

const raw = JSON.parse(readFileSync('catalog/catalog.json', 'utf8'));
const catalog = createCatalog(raw);
const sources = Object.fromEntries(sourcePaths(catalog).map((path) => [path, readFileSync(path, 'utf8')]));
const configurations = catalog.templates.flatMap(({ configurations }) => configurations);

test('repository-reviewed downloads match their reviewed package metadata and checksums', () => {
  const entries = JSON.parse(readFileSync('community/curated.json', 'utf8'));
  const references = new Set();
  for (const entry of entries) {
    assert.match(entry.slug, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
    assert.match(entry.version, /^\d+\.\d+\.\d+$/);
    assert.ok(entry.title && entry.description);
    const name = `${entry.slug}-${entry.version}`;
    assert.ok(!references.has(name), 'Duplicate curated listing');
    references.add(name);
    const bytes = readFileSync(`site/public/community/${name}.zip`);
    assert.deepEqual(inspectCommunityPackage(bytes), { schemaVersion: 1, slug: entry.slug, version: entry.version, license: 'MIT' });
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256);
  }
});

test('invalid module graphs and output paths fail before an export is offered', () => {
  const tracker = raw.templates.find(({ id }) => id === 'tracker');
  const broken = structuredClone({ ...raw, features:[], templates: [{ ...tracker,
    configurations: tracker.configurations.filter(({ id }) => id === tracker.defaultConfiguration) }] });
  broken.modules.find(({ id }) => id === 'express').requires = ['account-sessions'];
  assert.throws(() => createCatalog(broken), /needs exactly one provider/);
  broken.modules.find(({ id }) => id === 'express').requires = ['http-api'];
  assert.throws(() => createCatalog(broken), /cycle/);
  broken.modules.find(({ id }) => id === 'express').requires = [];
  broken.modules.find(({ id }) => id === 'express').conflicts = ['sqlite-storage'];
  assert.throws(() => createCatalog(broken), /conflicts/);
  assert.throws(() => catalog.resolve('tracker-docker-without-auth'), /unavailable/);
  for (const path of ['../project', 'a/../b', 'C:\\file', 'folder/.env', 'folder/.npmrc', 'aux.txt', '.git/config', 'data/private.sqlite']) {
    assert.equal(isSafeProjectPath(path), false, path);
  }
  broken.modules.find(({ id }) => id === 'express').conflicts = [];
  broken.modules.find(({ id }) => id === 'express').files = [{ source: 'LICENSE', output: 'tracker/CLIENT.tsx' }];
  assert.throws(() => composeProject(createCatalog(broken), sources, 'tracker-local'), /Duplicate output path/);
  const linkedLock = JSON.parse(sources['catalog/base-lock.json']);
  linkedLock.packages['node_modules/local-package'] = { resolved: '..', link: true };
  const linkedSources = { ...sources, 'catalog/base-lock.json': JSON.stringify(linkedLock) };
  assert.throws(() => composeProject(catalog, linkedSources, 'tracker-local'), /standalone npm lockfile/);
  assert.equal(recommend(catalog.templates, 'A campus help desk and knowledge base with a task checklist')[0].template.id, 'help-desk');
  assert.ok(recommend(catalog.templates, 'A weather dashboard').every(({ score }) => score === 0));
});

async function checkRuntime(configuration, origin) {
  const html = await fetch(origin);
  assert.equal(html.status, 200);
  const { template, capabilities } = catalog.resolve(configuration.id);
  assert.ok((await html.text()).includes(`<title>${template.name}</title>`));
  if (capabilities.includes('local-generation')) {
    assert.deepEqual((await request(origin, 'records')).data.rows, []);
    return;
  }
  if (['approvals', 'study-planner', 'csv-review', 'reading-library', 'budget-ledger', 'grant-tracker',
    'accessibility-remediation', 'field-inspection', 'dataset-labeling', 'exchange','rescue','dispatch','maintainer','shiftboard','assets','career','joblog','examprep','experiment-tracker','roadmap','practice','construction','subscription-planner','hackathon-team', 'incident-status', 'recipe-scaling', 'public-changelog'].includes(template.id)) return;
  if (capabilities.includes('account-sessions')) {
    return checkAccountIsolation(origin);
  }
  if (template.id === 'tracker') {
    const { data: task } = await request(origin, 'tasks', { status: 201, method: 'POST', body: { title: 'Exported task' } });
    assert.deepEqual((await request(origin, 'tasks')).data, [task]);
    return;
  }
  const { data: list } = await request(origin, 'articles');
  assert.equal(list.length, 3);
  assert.equal((await request(origin, 'articles?q=password')).data[0].title, 'Reset your password');
  assert.deepEqual((await request(origin, 'articles?q=galaxies')).data, []);
  if (capabilities.includes('article-answers')) {
    const { data: match } = await request(origin, 'chat', { method: 'POST', body: { question: 'How do I reset my password?' } });
    assert.equal(match.matched, true);
    assert.match(match.answer, /campus email/);
    const { data: miss } = await request(origin, 'chat', { method: 'POST', body: { question: 'quasars' } });
    assert.equal(miss.matched, false);
  } else {
    await request(origin, 'chat', { status: 404, method: 'POST', body: { question: 'password' } });
  }
}

async function checkApprovalUI(origin, grant) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });
  try {
    async function register(name) {
      const page = await browser.newPage();
      await page.goto(origin);
      await page.getByRole('button', { name: 'Register', exact: true }).click();
      await page.getByLabel('Name').fill(name);
      await page.getByLabel('Email').fill(`${name.toLowerCase()}@example.com`);
      await page.getByLabel('Password').fill(newSecret());
      await page.getByRole('button', { name: 'Create account' }).click();
      await page.getByRole('heading', { name: 'My requests' }).waitFor();
      return page;
    }
    const requester = await register('Requester');
    await requester.getByLabel('Title').fill('Access to a shared workspace');
    await requester.getByLabel('Details').fill('Access is needed for next week’s project.');
    await requester.getByRole('button', { name: 'Submit request' }).click();
    await requester.getByText('Request submitted.').waitFor();
    const reviewer = await register('Reviewer');
    await reviewer.getByText('Account ID', { exact: true }).click();
    grant(await reviewer.locator('details code').innerText());
    await reviewer.getByRole('button', { name: 'Refresh account and requests' }).click();
    await reviewer.getByRole('button', { name: 'Approve Access to a shared workspace' }).click();
    await reviewer.getByText('Request approved.').waitFor();
    await requester.getByRole('button', { name: 'Refresh account and requests' }).click();
    await requester.getByText('approved', { exact: true }).waitFor();
  } finally {
    await browser.close();
  }
}

async function checkNewLocalUI(origin, kind) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(origin);
    if (kind === 'study-planner') {
      await page.getByRole('button', { name: 'Load sample plan' }).click();
      await page.getByRole('status').filter({ hasText: /70 min planned.*40 min completed/ }).waitFor();
      const open = page.getByRole('checkbox', { name: 'Completed' }).last();
      await open.click();
      await page.getByRole('status').filter({ hasText: /70 min planned.*70 min completed/ }).waitFor();
      assert.ok(await open.isChecked());
    } else {
      await page.getByRole('button', { name: 'Load sample and replace dataset' }).click();
      await page.getByRole('status').filter({ hasText: /3 rows.*3 need review/ }).waitFor();
      await page.getByRole('button', { name: 'Remove row 2' }).click();
      await page.getByRole('button', { name: 'Edit row 2' }).click();
      await page.getByLabel('Team', { exact: true }).fill('Support');
      await page.getByRole('button', { name: 'Save row' }).click();
      await page.getByRole('link', { name: 'Download cleaned CSV' }).waitFor();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally { await browser.close(); }
}

async function starterSession(browser, origin, cookie, viewport) {
  const context = await browser.newContext({ viewport });
  await context.addCookies(cookie.split('; ').map((entry) => {
    const [name, ...parts] = entry.split('=');
    return { name, value: parts.join('='), url: origin };
  }));
  const page = await context.newPage();
  await page.goto(origin);
  return page;
}

async function checkProWorkflow(kind, page, browser, origin, shopper) {
  if (kind === 'grocery') {
    await page.getByRole('button', { name: 'Checkout', exact: true }).click();
    await page.locator('.grocery-store-hero-art').evaluate((photo) => photo.decode());
    await page.getByRole('group', { name: 'Product departments' }).getByRole('button', { name: 'Produce', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Add Greek Yogurt to cart' }).count(), 0);
    const search = page.getByLabel('Find a product');
    await search.fill('ORG-APL');
    await search.press('Enter');
    await page.getByRole('button', { name: 'View Organic Apples', exact: true }).click();
    const product = page.getByRole('dialog', { name: 'Organic Apples', exact: true });
    await product.getByText('012345670029', { exact: true }).waitFor();
    await product.getByRole('button', { name: 'Add to cart $1.89', exact: true }).click();
    await product.getByRole('button', { name: 'Close product details' }).click();
    await search.fill('');
    await page.getByRole('button', { name: /^Cart\b/i }).click();
    const cart = page.getByRole('dialog', { name: 'Cart', exact: true });
    await cart.getByRole('button', { name: 'Remove Organic Apples' }).click();
    await cart.getByLabel('Scan or enter barcode').fill('012345670012');
    await cart.getByRole('button', { name: 'Add scanned item' }).click();
    await cart.getByText('Greek Yogurt added to cart.').waitFor();
    await cart.getByRole('button', { name: 'Complete sale' }).click();
    const receipt = cart.locator('section').filter({ has: page.getByRole('heading', { name: 'Last receipt' }) });
    const receiptId = await receipt.locator('code').innerText();
    await cart.getByRole('button', { name: 'Close cart' }).click();
    await page.getByRole('button', { name: 'Activity' }).click();
    const journal = page.getByRole('row').filter({ hasText: receiptId.slice(0, 8) });
    await journal.getByText('Lot allocations', { exact: true }).click();
    await journal.getByText(/YOG-B42 · 1 ×/).waitFor();
    await page.getByRole('button', { name: 'Inventory' }).click();
    const lotInventory = page.getByRole('region', { name: 'Available and expired lots' });
    await page.getByLabel('Expiry window').selectOption('expired');
    await lotInventory.getByText('APL-C19', { exact: true }).waitFor();
    assert.equal(await lotInventory.getByText('YOG-B42', { exact: true }).count(), 0);
    await page.getByLabel('Expiry window').selectOption('soon');
    await lotInventory.getByText('YOG-B42', { exact: true }).waitFor();
    assert.equal(await lotInventory.getByText('APL-C19', { exact: true }).count(), 0);
    const nextWeek = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10);
    await page.getByRole('button', { name: 'Purchasing' }).click();
    await page.getByText('New supplier', { exact: true }).click();
    await page.getByLabel('Supplier name', { exact: true }).fill('Harbour Pantry');
    await page.getByLabel('Supplier code', { exact: true }).fill('HBR-PNTRY');
    await page.getByLabel('Ordering email', { exact: true }).fill('orders@harbour-pantry.example');
    await page.getByRole('button', { name: 'Add supplier', exact: true }).click();
    await page.getByText('Supplier added.', { exact: true }).waitFor();
    await page.getByText('New supplier', { exact: true }).click();
    await page.getByRole('button', { name: 'Order Wholegrain Bread' }).click();
    const firstLine = page.getByRole('group', { name: 'Order line 1', exact: true });
    assert.equal(await firstLine.getByLabel('Product', { exact: true }).inputValue(), 'WHL-BRN');
    assert.equal(await firstLine.getByLabel('Units', { exact: true }).inputValue(), '1');
    const draft = page.getByRole('group', { name: 'Purchase order draft' });
    await draft.getByRole('combobox', { name: 'Supplier' }).selectOption('HBR-PNTRY');
    await draft.getByLabel('Expected delivery').fill(nextWeek);
    await firstLine.getByLabel('Unit cost ($)').fill('1.25');
    await page.getByRole('button', { name: 'Place purchase order' }).click();
    const createdOrder = page.getByRole('region', { name: 'Harbour Pantry', exact: true });
    await createdOrder.getByText('Order value $1.25', { exact: true }).waitFor();
    await createdOrder.getByRole('button', { name: 'Cancel remaining units' }).click();
    await createdOrder.getByRole('button', { name: 'Confirm cancellation' }).click();
    await createdOrder.getByText('Cancelled', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: /North Market Produce/ }).click();
    await page.getByLabel('Delivery reference').fill('NM-1057');
    const apples = page.getByRole('group', { name: 'Organic Apples, lot 1', exact: true });
    await apples.getByLabel('Units received').fill('8');
    await apples.getByLabel('Lot reference').fill('APL-C23');
    await apples.getByLabel('Expiry date').fill(nextWeek);
    await page.getByRole('button', { name: 'Add another lot' }).click();
    const secondLot = page.getByRole('group', { name: 'Organic Apples, lot 2', exact: true });
    await secondLot.getByLabel('Units received').fill('4');
    await secondLot.getByLabel('Lot reference').fill('APL-C24');
    await page.getByRole('button', { name: 'Record delivery' }).click();
    await page.getByText('Delivery NM-1057 recorded.', { exact: true }).waitFor();
    const order = page.getByRole('region', { name: 'North Market Produce', exact: true });
    await order.getByText('Partially received', { exact: true }).waitFor();
    await order.getByText('12 units outstanding', { exact: true }).waitFor();
    await order.getByText(/NM-1057/).click();
    await order.getByText(/APL-C23 · 8 units/).waitFor();
    await order.getByText(/APL-C24 · 4 units/).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 1360, height: 960 });
  } else if (kind === 'retail') {
    const buyer = await starterSession(browser, origin, shopper, { width: 390, height: 844 });
    await buyer.locator('.retail-editorial').evaluate((photo) => photo.decode());
    await buyer.getByLabel('Search products').fill('CAN-TOTE');
    await buyer.getByRole('button', { name: 'View Canvas Market Tote' }).click();
    const product = buyer.getByRole('dialog', { name: 'Canvas Market Tote' });
    await product.getByText(/CAN-TOTE · \d+ available/).waitFor();
    await product.getByRole('button', { name: 'Add to bag · $28.50' }).click();
    await product.getByRole('button', { name: 'Close product details' }).click();
    await buyer.getByRole('button', { name: 'Shopping bag, 1 item', exact: true }).click();
    const bag = buyer.getByRole('dialog', { name: 'Shopping bag', exact: true });
    await bag.getByLabel('Delivery details').fill('Synthetic browser checkout');
    await bag.getByRole('button', { name: 'Place order' }).click();
    await bag.waitFor({ state: 'hidden' });
    await buyer.getByText('Synthetic browser checkout', { exact: true }).waitFor();
    assert.ok(await buyer.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Refresh data' }).click();
    const order = page.locator('article').filter({ hasText: 'Synthetic browser checkout' });
    await order.getByRole('button', { name: 'Mark packed' }).click();
    await order.getByText('packed', { exact: true }).waitFor();
  } else if (kind === 'employees') {
    await page.getByRole('button', { name: 'Attendance', exact: true }).click();
    await page.getByRole('button', { name: 'Check out', exact: true }).click();
    await page.getByText('Shift complete', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Leave desk' }).click();
    const request = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Maya Chen', exact: true }) });
    await request.getByLabel('Decision note').fill('Synthetic coverage confirmed.');
    await request.getByRole('button', { name: 'Record decision' }).click();
    await request.getByText('approved', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Leave journal' }).click();
    await page.getByRole('row', { name: /Maya Chen.*-3.*Approved leave/ }).waitFor();
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
  }
}

async function checkChatUI(page, browser, origin, peer, room) {
  const teammate = await starterSession(browser, origin, peer, { width: 390, height: 844 });
  await Promise.all([page, teammate].map(async (participant) => {
    await participant.getByRole('button', { name: room, exact: true }).click();
    await participant.getByRole('heading', { name: room, exact: true }).waitFor();
    await participant.getByText('Live', { exact: true }).waitFor();
  }));
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Streaming from a clean export.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  const message = teammate.getByRole('log', { name: 'Messages' }).getByText('Streaming from a clean export.', { exact: true });
  await message.waitFor({ timeout: 7_000 });
  assert.ok(await teammate.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function captureStarter(kind, origin, { cookie, incident, demo, shopper, peer }) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });
  try {
    const page = await starterSession(browser, origin, cookie, { width: 1200, height: 900 });
    if (incident) {
      await page.getByRole('button', { name: new RegExp(incident) }).click();
      await page.getByRole('heading', { name: 'Timeline' }).waitFor();
      await page.getByText('Acknowledge outage', { exact: false }).waitFor();
    } else if (kind === 'inventory') {
      await page.getByRole('cell', { name: 'FIELD', exact: true }).first().waitFor();
    } else if (kind !== 'chat') {
      await page.getByRole('heading', { name: demo, exact: true }).waitFor();
    }
    if (kind === 'chat') await checkChatUI(page, browser, origin, peer, demo);
    else await checkProWorkflow(kind, page, browser, origin, shopper);
    const directory = process.env.STARTER_PREVIEW_DIR;
    if (directory) {
      mkdirSync(directory, { recursive: true });
      await page.screenshot({ path: join(directory, `${kind}.png`), fullPage: true, animations: 'disabled' });
    }
  } finally { await browser.close(); }
}

async function checkPlantCareUI(origin, { cookie, demoDate }) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies(cookie.split('; ').map((entry) => {
      const [name, ...parts] = entry.split('=');
      return { name, value: parts.join('='), url: origin };
    }));
    const page = await context.newPage();
    await page.goto(origin);
    await page.getByLabel('Round date').fill(demoDate);
    const basil = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Lemon basil' }) });
    await basil.getByLabel('Care notes').fill('Soil was dry. Watered the basil.');
    await basil.getByRole('button', { name: 'Mark Lemon basil complete' }).click();
    await basil.getByText('Soil was dry. Watered the basil.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Add schedule' }).count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.STARTER_PREVIEW_DIR) {
      const directory = process.env.STARTER_PREVIEW_DIR;
      mkdirSync(directory, { recursive: true });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.screenshot({ path: join(directory, 'plant-care.png'), fullPage: true, animations: 'disabled' });
    }
  } finally { await browser.close(); }
}

async function checkSupplierQuotesUI(origin, { owner, cookie, demoTitle }) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });
  try {
    async function signedIn(session, viewport) {
      const context = await browser.newContext({ viewport });
      await context.addCookies(session.split('; ').map((entry) => {
        const [name, ...parts] = entry.split('=');
        return { name, value: parts.join('='), url: origin };
      }));
      const page = await context.newPage();
      await page.goto(origin);
      return page;
    }
    const requester = await signedIn(owner, { width: 390, height: 844 });
    await requester.getByLabel('Request title').fill('Mobile purchase for art supplies');
    await requester.getByLabel('What are you buying?').fill('Paper and drawing pencils for the community studio.');
    await requester.getByRole('button', { name: 'Create request' }).click();
    await requester.getByRole('heading', { name: 'Mobile purchase for art supplies' }).waitFor();
    for (const [supplier, amount, days] of [['Moss Stationery', '32.40', '5'], ['Kestrel Paper', '39.90', '2']]) {
      await requester.getByLabel('Supplier', { exact: true }).fill(supplier);
      await requester.getByLabel('Total in USD').fill(amount);
      await requester.getByLabel('Lead time in days').fill(days);
      await requester.getByRole('button', { name: 'Record quote' }).click();
      await requester.getByRole('rowheader', { name: supplier }).waitFor();
    }
    await requester.getByLabel('Selected supplier').selectOption({ label: 'Kestrel Paper · 39.90 USD · 2 days' });
    await requester.getByLabel('Selection rationale').fill('Fast delivery meets the studio opening date.');
    await requester.getByRole('button', { name: 'Record selection' }).click();
    await requester.getByRole('rowheader', { name: /Kestrel Paper Selected/ }).waitFor();
    assert.ok(await requester.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    const reviewer = await signedIn(cookie, { width: 1280, height: 900 });
    await reviewer.getByRole('button', { name: new RegExp(demoTitle) }).click();
    await reviewer.getByRole('heading', { name: demoTitle, exact: true }).waitFor();
    await reviewer.getByRole('rowheader', { name: /Birch Supply Co. Selected/ }).waitFor();
    assert.equal(await reviewer.getByRole('button', { name: 'Record selection' }).count(), 0);
    if (process.env.STARTER_PREVIEW_DIR) {
      const directory = process.env.STARTER_PREVIEW_DIR;
      mkdirSync(directory, { recursive: true });
      await reviewer.screenshot({ path: join(directory, 'supplier-quotes.png'), fullPage: true, animations: 'disabled' });
    }
  } finally { await browser.close(); }
}

// CI balances the expensive Docker boots separately. Local runs keep every configuration.
const shard = Number(process.env.EXPORT_INDEX ?? 0);
const total = Number(process.env.EXPORT_TOTAL ?? 1);
assert.ok(Number.isInteger(shard) && Number.isInteger(total) && shard >= 0 && shard < total);
let dockerIndex=0,localIndex=0;
for (const configuration of configurations) {
  const index=configuration.id.includes('docker')?dockerIndex++:localIndex++;
  if(index % total !== shard)continue;
  test(`clean ZIP install and boot: ${configuration.id}`, { timeout: 180_000 }, async (t) => {
    const files = composeProject(catalog, sources, configuration.id);
    const bytes = archiveProject(files);
    assert.deepEqual(bytes, archiveProject(composeProject(catalog, sources, configuration.id)));
    const entries = unzipSync(bytes);
    assert.deepEqual(Object.keys(entries), [...files.keys()]);
    assert.ok(!Object.hasOwn(entries, '.env'));
    assert.equal(JSON.parse(strFromU8(entries['project.json'])).configuration, configuration.id);
    assert.equal(Object.hasOwn(entries, 'auth/session.mjs'), configuration.id.endsWith('-auth'));
    assert.equal(Object.hasOwn(entries, 'help-desk/chatbot.mjs'), configuration.id.endsWith('-chat'));
    mkdirSync('.verify', { recursive: true });
    const cwd = mkdtempSync(join('.verify', `${configuration.id}-`));
    let stop = async () => {};
    t.after(async () => {
      try { await stop(); } finally { rmSync(cwd, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); }
    });
    for (const [path, contents] of Object.entries(entries)) {
      assert.ok(isSafeProjectPath(path));
      const filename = join(cwd, path);
      mkdirSync(dirname(filename), { recursive: true });
      writeFileSync(filename, contents);
    }

    function preflight(environment) {
      const report=JSON.parse(execFileSync(process.execPath,['doctor.mjs','--json'],{cwd,env:environment,encoding:'utf8'}));
      assert.equal(report.configuration,configuration.id);
      assert.deepEqual(report.failures,[]);
    }
    const port = await availablePort();
    const origin = `http://127.0.0.1:${port}`;
    async function recordQualityEvidence(session) {
      const directory = process.env.STARTER_QUALITY_EVIDENCE_DIR;
      if (!directory || catalog.resolve(configuration.id).template.defaultConfiguration !== configuration.id) return;
      const { collectBrowserEvidence } = await import('../community/browser-evidence.mjs');
      const { baselineId } = await describeBaseline(files);
      const browser = await collectBrowserEvidence(origin, { session });
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, `${configuration.id}.json`), JSON.stringify({ baselineId, browser }, null, 2));
    }
    const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: newSecret(),
      TRACKER_HOST_PORT: String(port), HELP_DESK_HOST_PORT: String(port), APPROVALS_HOST_PORT: String(port) };
    for (const key of ['DATABASE_PATH', 'TRACKER_MODE', 'HELP_DESK_CHATBOT', 'NODE_TEST_CONTEXT']) delete env[key];
    if (catalog.resolve(configuration.id).capabilities.includes('postgres-storage')) {
      const kind = catalog.resolve(configuration.id).template.id;
      const dbPort = await availablePort();
      const password = newSecret();
      const pgEnv = { ...env, PG_HOST_PORT: String(dbPort), POSTGRES_PASSWORD: password, APP_HOST_PORT: String(port),
        DATABASE_URL: `postgresql://starter:${password}@127.0.0.1:${dbPort}/starter` };
      const name = `ops-test-${randomBytes(5).toString('hex')}`;
      const docker = (...args) => execFileSync('docker', ['compose', '-p', name, ...args], { cwd, env: pgEnv, encoding: 'utf8', stdio: 'pipe' });
      const testCleanInstall = () => {
        assert.ok(process.env.npm_execpath, 'Run this test with npm run test:phase2.');
        const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, env: pgEnv, stdio: 'inherit' });
        npm('ci', '--no-fund'); npm('run', 'build'); npm('test');
      };
      stop = async () => { docker('down', '--volumes', '--rmi', 'local'); };
      if (configuration.id.includes('-docker-')) {
        preflight(pgEnv);
        docker('up', '--build', '--detach', '--wait');
        await waitForTracker(origin);
        assert.equal((await fetch(origin)).status, 200);
        const persist = await verifyOperations(kind, origin, (role, id) => docker('exec', '-T', 'app', 'node', 'ops/grant-role.mjs', kind, role, id),
          (id) => {
            assert.match(id, /^[0-9a-f-]{36}$/);
            docker('exec', '-T', 'db', 'psql', '-U', 'starter', '-d', 'starter', '-v', 'ON_ERROR_STOP=1', '-c',
              `UPDATE incidents SET created_at='2026-01-01T00:00:00Z', acknowledged_at='2026-01-01T00:01:00Z', resolved_at='2026-01-01T00:03:00Z' WHERE id='${id}'`);
          });
        docker('down'); docker('up', '--no-build', '--detach', '--wait');
        await waitForTracker(origin); await persist.verify();
        if (persist.demo || persist.verifyDemo) {
          const seedArgs = ['exec', '-T', 'app', 'node', 'ops/seed-demo.mjs', kind, ...(persist.demoAccountId ? [persist.demoAccountId] : [])];
          for (let run = 0; run < 2; run++) docker(...seedArgs);
          if (persist.verifyDemo) await persist.verifyDemo();
          else {
            const { data } = await request(origin, kind, { cookie: persist.cookie });
            const entries = kind === 'lending' ? data.equipment.map(({ name }) => name) : data.map(({ title }) => title);
            assert.equal(entries.filter((title) => title === persist.demo).length, 1);
          }
        }
        if (kind === 'plant-care') {
          await checkPlantCareUI(origin, persist);
        } else if (kind === 'supplier-quotes') {
          await checkSupplierQuotesUI(origin, persist);
        } else if (kind === 'appointments' && process.env.PLAYWRIGHT_CHROMIUM_CHANNEL) {
          const { chromium } = await import('playwright');
          const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });
          try {
            const page = await starterSession(browser, origin, persist.cookie, { width: 390, height: 844 });
            await page.getByRole('heading', { name: 'Staff schedule' }).waitFor();
            await page.getByRole('heading', { name: 'Sample consultation' }).waitFor();
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          } finally { await browser.close(); }
        } else if (process.env.STARTER_PREVIEW_DIR || ['grocery','retail','employees','chat'].includes(kind)) await captureStarter(kind, origin, persist);
        if (persist.verifyDemo) testCleanInstall();
        await recordQualityEvidence(persist.cookie);
      } else {
        docker('up', '--detach', '--wait', 'db');
        testCleanInstall();
      }
    } else if (files.has('compose.yaml')) {
      preflight(env);
      const project = `starter-test-${randomBytes(5).toString('hex')}`;
      const docker = (...args) => {
        try {
          return execFileSync('docker', ['compose', '-p', project, ...args], { cwd, env, encoding: 'utf8', stdio: 'pipe' });
        } catch (error) {
          throw new Error(`${error.message}\n${error.stdout ?? ''}`, { cause: error });
        }
      };
      stop = async () => { docker('down', '--volumes', '--rmi', 'local'); };
      docker('up', '--build', '--detach');
      await waitForTracker(origin);
      const service = catalog.resolve(configuration.id).template.id;
      const tracker = await checkRuntime(configuration, origin);
      const approval = service === 'approvals' ? await checkApprovalWorkflow(origin, (id) =>
        docker('exec', '-T', service, 'node', 'approvals/grant-reviewer.mjs', id)) : undefined;
      const firstContainer = docker('ps', '-q', service).trim();
      assert.ok(firstContainer);
      if (service === 'help-desk') {
        docker('exec', '-T', service, 'node', '--input-type=module', '-e',
          'import {DatabaseSync} from "node:sqlite"; const db = new DatabaseSync(process.env.DATABASE_PATH); db.prepare("INSERT INTO articles(title,body) VALUES (?,?)").run("Persistence marker","Volume verification article");');
      }
      docker('down');
      docker('up', '--no-build', '--detach');
      await waitForTracker(origin);
      const secondContainer = docker('ps', '-q', service).trim();
      assert.ok(secondContainer && secondContainer !== firstContainer);
      if (tracker) assert.deepEqual((await request(origin, 'tasks', { cookie: tracker.owner })).data, [tracker.task]);
      else if (approval) await checkApprovalPersistence(origin, approval);
      else assert.equal((await request(origin, 'articles?q=persistence')).data[0].title, 'Persistence marker');
    } else {
      assert.ok(process.env.npm_execpath, 'Run this test with npm run test:phase2.');
      const npm = (...args) => {
        try {
          return execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, env, encoding: 'utf8', stdio: 'pipe' });
        } catch (error) {
          throw new Error(`${error.message}\n${error.stdout ?? ''}`);
        }
      };
      npm('ci', '--no-fund');
      preflight(env);
      npm('run', 'build');
      npm('test');
      const pkg = JSON.parse(strFromU8(entries['package.json']));
      const [command, ...args] = pkg.scripts.start.split(' ');
      assert.equal(command, 'node');
      const child = spawn(process.execPath, args, { cwd, env });
      let errors = '';
      child.stderr.on('data', (data) => { errors += data; });
      stop = async () => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      };
      await waitForTracker(origin, () => assert.equal(child.exitCode, null, errors));
      const result = await checkRuntime(configuration, origin);
      if (configuration.id === 'approvals-local-auth' && process.env.PLAYWRIGHT_CHROMIUM_CHANNEL) {
        await checkApprovalUI(origin, (id) => npm('run', 'grant-reviewer', '--', id));
      }
      const { template } = catalog.resolve(configuration.id);
      if (process.env.PLAYWRIGHT_CHROMIUM_CHANNEL && ['study-planner', 'csv-review'].includes(template.id)) {
        await checkNewLocalUI(origin, template.id);
      }
      await recordQualityEvidence(result?.owner);
    }
  });
}

test('customized study-planner-local export builds, tests and serves its chosen header',{timeout:120000},async t=>{
  const {buildPlan,describe}=await import('./architect.mjs');
  const {files}=await buildPlan(catalog,{
    schemaVersion:1,name:'Study & Review',slug:'study-review',description:'Prepare for exams',theme:'Plum',dark:true,
    agent:'Cursor',configuration:'study-planner-local-calendar-reporting',...describe('Study planner. Add a printable view.')
  },(id,tasks)=>composeProject(catalog,sources,id,{tasks}));
  const entries=unzipSync(archiveProject(files));
  mkdirSync('.verify',{recursive:true});
  const cwd=mkdtempSync(join('.verify','architect-'));
  const port=await availablePort();
  const env={...process.env,PORT:String(port),HOST:'127.0.0.1'};
  for(const key of ['NODE_TEST_CONTEXT','DATABASE_PATH'])delete env[key];
  let child;
  t.after(async()=>{
    if(child&&child.exitCode===null&&child.signalCode===null){
      const done=once(child,'exit');child.kill();await done;
    }
    rmSync(cwd,{recursive:true,force:true,maxRetries:4,retryDelay:250});
  });
  for(const [path,data] of Object.entries(entries)){
    assert.ok(isSafeProjectPath(path));
    const file=join(cwd,path);
    mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);
  }
  for(const command of [['ci','--no-fund'],['run','build'],['test']]){
    execFileSync(process.execPath,[process.env.npm_execpath,...command],{cwd,env,stdio:'pipe'});
  }
  child=spawn(process.execPath,['study-planner/server.mjs'],{cwd,env});
  const origin='http://127.0.0.1:'+port;
  await waitForTracker(origin);
  const html=await (await fetch(origin)).text();
  assert.ok(html.includes('Study &amp; Review'));
  assert.match(html,/project-brand/);
  assert.equal((await fetch(origin+'/api/features/calendar')).status,200);
});
