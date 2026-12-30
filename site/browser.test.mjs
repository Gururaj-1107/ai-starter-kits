import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { archiveProject } from './archive.mjs';
import { stampProject } from './project-version.mjs';
import { availablePort } from '../tests/tracker-harness.mjs';
import packageInfo from './package.json' with { type: 'json' };

async function previewOrigin(t, base = '/') {
  if (process.env.PUBLIC_SITE_URL) return process.env.PUBLIC_SITE_URL;

  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}${base}`;
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--config', 'site/vite.config.mjs',
    '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--base', base, '--bypass-lock']);
  let previewError = '';
  child.stderr.setEncoding('utf8').on('data', (chunk) => { previewError += chunk; });
  t.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  });
  for (let attempt = 0; attempt < 40; attempt++) {
    assert.equal(child.exitCode, null, `Site preview exited before responding.\n${previewError}`);
    if (await fetch(origin).then((response) => response.ok).catch(() => false)) return origin;
    await setTimeout(250);
  }
  throw new Error('Site preview did not respond');
}

async function followHeader(page, name) {
  const link = page.locator('.site-header').getByRole('link', { name, exact: true });
  if (!(await link.isVisible())) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await link.click();
}

// Visiting My workspace checks availability. Task edits must never trigger a write.
function workspaceStatus(origin) {
  return 'GET ' + new URL('/api/v1/status', origin).href;
}

async function openProjectTools(page) {
  await followHeader(page, 'Documentation');
  await page.getByRole('link', { name: 'Troubleshoot or upgrade a project' }).click();
}

async function openWorkspaceTasks(page) {
  await followHeader(page, 'My workspace');
  const summary=page.locator('summary').filter({hasText:/^Project tasks for /});
  await summary.waitFor();
  if(!await summary.evaluate(el=>el.parentElement.open))await summary.click();
  await page.locator('details.handoff[open]').filter({has:summary}).waitFor();
}

test('the homepage gallery cycles through all live demos and configures the selected starter', { timeout: 30_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true });
  await page.goto(origin);
  const gallery = page.getByRole('group', { name: 'Featured starter previews' });
  const demo = gallery.getByRole('link', { name: 'Try live demo', exact: true });
  await demo.waitFor();
  assert.equal(await page.locator('.landing-actions').getByRole('link').count(), 2);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440, 1024, 930, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width);
  }

  for (const id of ['retail', 'resume-analyzer', 'employees', 'personal-assistant', 'pdf-chat', 'grocery', 'chat']) {
    assert.equal(await demo.getAttribute('href'), new URL('demo/?starter=' + id, origin).href);
    await gallery.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await gallery.getByRole('button', { name: 'Next starter' }).click();
  }
  assert.equal(await demo.getAttribute('href'), new URL('demo/?starter=retail', origin).href);
  await gallery.evaluate(target => {
    const touch = clientX => new Touch({ identifier: 1, target, clientX, clientY: 400 });
    target.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(240)], bubbles: true }));
    target.dispatchEvent(new TouchEvent('touchend', { changedTouches: [touch(80)], bubbles: true }));
  });
  await gallery.getByText('AI Resume Analyzer', { exact: true }).waitFor();
  await gallery.getByRole('button', { name: 'Configure starter' }).click();
  await page.waitForURL(new URL('build/?configuration=resume-analyzer-local', origin).href);
  assert.equal(page.context().pages().length, 1);
});

test('the homepage slideshow loops in view with only step buttons', { timeout: 30_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 620 }, reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto(origin);
  const slides = page.getByRole('group', { name: 'Starter Kits walkthrough', exact: true });
  const browse = slides.getByRole('button', { name: 'Browse', exact: true });
  await browse.waitFor();
  assert.equal(await slides.getByRole('button').count(), 3);
  await page.clock.fastForward(6000);
  assert.equal(await browse.getAttribute('aria-pressed'), 'true');

  await page.getByRole('link', { name: 'See the walkthrough', exact: true }).click();
  await slides.locator('.walkthrough-screen').scrollIntoViewIfNeeded();
  await slides.locator('.walkthrough-caption[aria-live="off"]').waitFor();
  await page.clock.runFor(5000);
  await slides.getByRole('button', { name: 'Try live', pressed: true }).waitFor();
  const image = slides.getByRole('img', { name: /Cedar & Stem grocery storefront/ });
  assert.ok(parseFloat(await image.evaluate((element) => getComputedStyle(element).transitionDuration)) >= 0.5);
  await page.clock.runFor(5000);
  await slides.getByRole('button', { name: 'Download', pressed: true }).waitFor();
  await page.clock.runFor(5000);
  await slides.getByRole('button', { name: 'Browse', pressed: true }).waitFor();

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await slides.locator('.walkthrough-caption[aria-live="polite"]').waitFor();
  await page.clock.runFor(6000);
  assert.equal(await browse.getAttribute('aria-pressed'), 'true');
});

test('the walkthrough handles the wheel over either column and releases the page at its edges', { timeout: 30_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1366, height: 720 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(5000);
  await page.goto(origin);
  const tour = page.getByRole('group', { name: 'Starter Kits walkthrough' });
  const screen = tour.locator('.walkthrough-screen');
  const active = (name) => tour.getByRole('button', { name, pressed: true });
  await screen.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await tour.locator('.walkthrough-caption[aria-live="off"]').waitFor();
  const top = await page.evaluate(() => scrollY);
  assert.ok(top > 0 && await page.evaluate(() => scrollY + innerHeight < document.documentElement.scrollHeight));
  await screen.hover();
  await page.mouse.wheel(0, 110);
  await active('Try live').waitFor();
  await screen.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  assert.equal(await page.evaluate(() => scrollY), top);

  // Zoom, horizontal motion and modified scrolling must stay native. A burst of
  // small trackpad events should move back once, without scrolling the page.
  const results = await screen.evaluate(el => {
    const wheel = init => el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init }));
    return [wheel({ ctrlKey: true, deltaY: 100 }), wheel({ deltaX: 80, deltaY: 4 }),
      wheel({ shiftKey: true, deltaY: 100 }), ...Array.from({ length: 20 }, () => wheel({ deltaY: -4 }))];
  });
  assert.deepEqual(results.slice(0, 3), [true, true, true]);
  assert.ok(results.slice(3).every(value => !value));
  await active('Browse').waitFor();
  await screen.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  await page.mouse.wheel(0, -80);
  await page.waitForFunction(y => scrollY < y, top);

  await active('Browse').click();
  await tour.getByRole('button', { name: 'Try live' }).click();
  await tour.locator('.landing-overview-copy').hover();
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 100);
  await active('Download').waitFor();
  await screen.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  assert.equal(await page.evaluate(() => scrollY), before);
  await page.mouse.wheel(0, 100);
  await page.waitForFunction(y => scrollY > y, before);
});

test('the homepage slideshow supports manual steps with reduced motion under a repository prefix', { timeout: 30_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 844 }, reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto(origin);
  await page.getByRole('link', { name: 'See the walkthrough', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#overview-heading');
  const slides = page.getByRole('group', { name: 'Starter Kits walkthrough', exact: true });
  await slides.getByRole('button', { name: 'Browse', pressed: true }).waitFor();
  await page.clock.fastForward(6000);
  assert.equal(await slides.getByRole('button', { name: 'Browse', exact: true }).getAttribute('aria-pressed'), 'true');

  await slides.getByRole('button', { name: 'Download', exact: true }).click();
  const image = slides.getByRole('img', { name: 'Grocery project setup commands and ZIP file preview' });
  await image.evaluate((element) => element.decode());
  assert.equal(await image.getAttribute('src'), new URL('showcase/download-grocery.webp', origin).href);
  assert.equal(await image.evaluate((element) => getComputedStyle(element).transitionDuration), '0s');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await slides.locator('video').count(), 0);
});

test('Guest browsing and Log in support GitHub sign-in with a hosted fallback', { timeout: 35_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
  const loginUrl = new URL('login/', origin).href;
  const heading = page.getByRole('heading', { name: 'Log in to Starter Kits', exact: true });
  const headerLogin = page.locator('.site-header').getByRole('link', { name: 'Log in', exact: true });
  const authorizeUrl = 'https://github.com/login/oauth/authorize?client_id=fixture';
  const authRequests = [];
  await page.route('**/api/v1/status', (route) => route.fulfill({ json: { savedProjects: true } }));
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ contentType: 'application/json', body: 'null' }));
  await page.route('**/api/auth/sign-in/social', (route) => {
    authRequests.push(route.request().postDataJSON());
    return route.fulfill({ json: { url: authorizeUrl } });
  });
  await page.context().route(authorizeUrl, (route) => route.fulfill({ body: 'GitHub authorization fixture' }));
  await page.goto(origin);
  await headerLogin.waitFor();
  assert.equal(await headerLogin.getAttribute('href'), loginUrl);
  assert.equal(await page.getByRole('button', { name: 'Menu', exact: true }).getAttribute('aria-expanded'), 'false');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('main').getByRole('link', { name: 'Browse starters', exact: true }).click();
  await page.getByRole('heading',{name:'Browse starters'}).waitFor();
  await headerLogin.click();
  await heading.waitFor();
  assert.equal(page.url(), loginUrl);
  assert.equal(authRequests.length, 0);
  await page.getByRole('button', { name: 'Continue with GitHub', exact: true }).click();
  const popup=page.context().pages().find(p=>p!==page)??await page.context().waitForEvent('page');
  await popup.waitForURL(authorizeUrl);
  assert.deepEqual(authRequests, [{ provider:'github',callbackURL:new URL('login/?complete=1',origin).href,
    errorCallbackURL:new URL('login/?failed=1',origin).href,disableRedirect:true }]);
  await popup.close();
  await page.getByText(/Sign-in did not finish/).waitFor();
  assert.equal(page.context().pages().length, 1);

  await page.route('**/api/v1/status', (route) => route.fulfill({ json: { savedProjects: false } }));
  await page.goto(origin);
  await headerLogin.click();
  const hostedLogin = page.getByRole('link', { name: 'Log in on hosted Starter Kits', exact: true });
  await hostedLogin.waitFor();
  assert.equal(new URL(await hostedLogin.getAttribute('href')).hostname, 'starter-kits.starter-kits-worker.workers.dev');
  await page.getByRole('link', { name: 'Browse as a guest', exact: true }).click();
  await page.getByRole('heading', { name: 'Browse starters', exact: true }).waitFor();
  assert.equal(authRequests.length, 1);
});

test('project links stay in the desktop header and open from the mobile menu', { timeout: 30_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(origin);
  const header = page.locator('.site-header');
  const menu = header.getByRole('button', { name: 'Menu', exact: true });
  const brand = header.getByRole('link', { name: 'Starter Kits', exact: true });
  const open = header.getByRole('link', { name: 'Continue project', exact: true });
  const saved = header.getByRole('link', { name: 'My workspace', exact: true });
  const docs = header.getByRole('link', { name: 'Documentation', exact: true });
  await saved.waitFor();
  assert.equal(await open.count(), 1);
  await page.evaluate(() => document.fonts.ready);

  for (const width of [1440, 1120, 1024, 900, 768]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await menu.isVisible(), false, `Desktop menu at ${width}px`);
    const [wordmark, savedLink, docsLink] = await Promise.all([brand, saved, docs].map((link) => link.boundingBox()));
    assert.ok(Math.abs(wordmark.y + wordmark.height / 2 - savedLink.y - savedLink.height / 2) < 2, `Project links row at ${width}px`);
    assert.ok(savedLink.x + savedLink.width <= width, `Project links fit at ${width}px`);
    assert.ok(docsLink.x + docsLink.width <= savedLink.x || docsLink.y >= savedLink.y + savedLink.height, `Nav clears project links at ${width}px`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const [link, path, heading] of [[docs, 'docs/', 'Documentation'], [saved, 'saved/', 'Saved projects']]) {
    assert.equal(await link.isVisible(), false);
    await menu.click();
    assert.equal(await open.count(), 1);
    await link.click();
    await page.getByRole('heading', { name: heading, level: 1, exact: true }).waitFor();
    assert.equal(page.url(), new URL(path, origin).href);
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  }
  assert.equal(page.context().pages().length, 1);
});

test('page navigation fades on entry and return without resetting search or overriding reduced motion', { timeout: 35_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  page.setDefaultTimeout(8000);
  await page.goto(origin);
  await page.locator('#page-title').waitFor();
  await page.evaluate(() => {
    window.fades = [];
    document.addEventListener('animationstart', ({ animationName, target }) => {
      if (animationName === 'page-enter' && target.matches('.site-main > :is(div, section), .page-turn')) {
        window.fades.push(target.classList.contains('page-turn') ? 'turn' : target.querySelector('h1')?.id);
      }
    });
  });
  const waitForFade = (name, count = 1) => page.waitForFunction(
    ([id, n]) => window.fades.filter(value => value === id).length >= n, [name, count]);
  await followHeader(page, 'Browse starters');
  await waitForFade('browse-heading');
  await waitForFade('turn');
  await page.getByRole('navigation', { name: 'Catalog pages' }).getByText('Next').click();
  await waitForFade('turn', 2);
  const search = page.getByRole('searchbox', { name: 'Search starters' });
  await search.fill('Solar Yield Lab');
  await page.getByRole('link', { name: 'Details for Solar Yield Lab' }).click();
  await waitForFade('starter-heading');
  await page.goBack();
  await waitForFade('browse-heading', 2);
  assert.equal(await search.inputValue(), 'Solar Yield Lab');
  await page.setViewportSize({ width: 390, height: 844 });
  await followHeader(page, 'Documentation');
  await waitForFade('docs-title');
  const docs = page.locator('.docs-page');
  assert.equal(await docs.evaluate(el => getComputedStyle(el).animationDuration), '0.64s');
  await page.goto(new URL('demo/?starter=grocery', origin).href);
  const demo = page.locator('.live-demo:not(:has(> .play-loading))');
  await demo.waitFor();
  assert.equal(await demo.evaluate(el => getComputedStyle(el).animationName), 'page-enter');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await demo.evaluate(el => getComputedStyle(el).animationName), 'none');
  await page.goBack();
  await docs.waitFor();
  assert.equal(await docs.evaluate(el => getComputedStyle(el).animationName), 'none');
});

test('routed pages support deep links and setup fits desktop and phone layouts', { timeout: 40_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const onlyTab = page.context();
  await page.goto(origin);
  await page.getByRole('group', { name: 'Featured starter previews' }).waitFor();
  assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
  assert.equal(await page.getByRole('searchbox', { name: 'Search starters' }).count(), 0);
  assert.equal(await page.getByRole('region', { name: 'Compare configurations' }).count(), 0);
  await followHeader(page, 'Browse starters');
  await page.getByRole('link',{name:'Compare configurations',exact:true}).click();
  const compareUrl = new URL('compare/', origin).href;
  assert.equal(page.url(), compareUrl);
  await page.reload();
  await page.getByRole('heading', { name: 'Compare configurations', level: 1 }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Browse starters' }).waitFor();
  await page.goForward();
  await page.getByRole('heading', { name: 'Compare configurations', level: 1 }).waitFor();

  await page.goto(new URL('?configuration=grocery-docker-auth#checklist-heading', origin).href);
  await page.getByRole('heading', { name: 'Configure Grocery Management System', level: 1 }).waitFor();
  assert.equal(new URL(page.url()).pathname, new URL('build/', origin).pathname);
  assert.match(await page.locator('.configuration-summary .quality-badge').innerText(), /^Quality score \u00b7 \d+(?:\.\d)?\/100$/);
  assert.equal(await page.getByText('View breakdown', { exact: true }).count(), 0);
  assert.equal(new URL(page.url()).hash, '#export-heading');
  assert.equal(await page.locator('#checklist-heading, .setup-checks').count(), 0);
  const setup = page.getByRole('region', { name: 'Download and setup' });
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await setup.evaluate(panel => panel.scrollWidth <= panel.clientWidth &&
      document.documentElement.scrollWidth <= innerWidth), 'Setup overflow at ' + width);
  }
  const screenshot = page.getByRole('button', { name: 'Open full screenshot of Grocery Management System' });
  await screenshot.click();
  const dialog = page.getByRole('dialog', { name: 'Screenshot of Grocery Management System' });
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await screenshot.evaluate((button) => button === document.activeElement), true);
  assert.equal(onlyTab.pages().length, 1);
});

test('screenshots fit the viewport and keep the toolbar visible while zoomed', {timeout: 35000}, async t => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  for (const path of ['build/?configuration=resume-analyzer-local', 'starter/?id=grocery', 'starter/?id=solar']) {
    await page.goto(origin + path);
    const trigger = page.getByRole('button', {name:/Open full screenshot/});
    const dialog = page.getByRole('dialog', {name:/Screenshot of/});
    await trigger.click();
    await dialog.locator('img').evaluate(img => img.decode());
    for (const [width,height] of [[1136,692], [768,1024], [640,320], [390,844]]) {
      await page.setViewportSize({width,height});
      assert.ok(await dialog.evaluate(el => {
        const image = el.querySelector('img').getBoundingClientRect();
        const bounds = el.getBoundingClientRect();
        return bounds.top > 0 && bounds.bottom < innerHeight && bounds.left > 0 && bounds.right < innerWidth &&
          image.width > 0 && image.height > 0 && [el,el.querySelector('.screenshot-canvas')].every(node =>
            node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight);
      }), path + ' overflow at ' + width);
    }
    const close = dialog.getByRole('button',{name:'Close screenshot'});
    const zoom = dialog.getByRole('button',{name:'Zoom in'});
    const canvas = dialog.locator('.screenshot-canvas');
    const before = await close.boundingBox();
    await zoom.click();
    assert.ok(await canvas.evaluate(el => { el.scrollTo(100,100); return el.scrollLeft > 0; }));
    assert.deepEqual(await close.boundingBox(),before);
    await dialog.getByRole('button',{name:'Fit screenshot'}).click();
    assert.equal(await canvas.evaluate(el => el.scrollLeft + el.scrollTop),0);
    await zoom.click();
    await close.click();
    await trigger.click();
    await zoom.waitFor();
    await page.mouse.click(2,2);
    await dialog.waitFor({state:'hidden'});
    assert.ok(await trigger.evaluate(button => button === document.activeElement));
  }
});

// The recommendation belongs to the whole gallery entry, beside its linked title.
async function assertRecommended(button) {
  const describedBy = await button.getAttribute('aria-describedby');
  const match = describedBy?.split(' ').find(id => id.startsWith('match-'));
  assert.ok(match, 'Missing recommendation description');
  const reason = button.locator('..').locator('#' + match);
  assert.ok(await reason.isVisible(), 'Recommendation is hidden');
  assert.match(await reason.innerText(), /Recommended/);
}

test('browser ranks starters, explains compatibility, and downloads matching projects', { timeout: 90_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ acceptDownloads: true, reducedMotion: 'reduce' });
  const errors = [];
  const externalRequests = [];
  const requested = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    requested.push(new URL(request.url()).pathname);
    if (new URL(request.url()).origin !== new URL(origin).origin) externalRequests.push(request.url());
  });
  await page.goto(new URL('catalog/', origin).href);
  assert.ok(!requested.some((path) => /\/assets\/(tracker-|help-desk-|approvals-|inventory-|incidents-|tokenizer-)/.test(path)));
  const catalog = page.getByRole('region', { name: 'Browse starters' });
  const waitForConfigurationFocus = () => page.waitForFunction(() => document.activeElement?.id === 'configure-heading');
  await catalog.getByRole('button', { name: 'Filters', exact: true }).click();
  await catalog.getByLabel('Filter by domain').selectOption('Operations');
  await catalog.getByLabel('Filter by workflow').selectOption('Stock management');
  await catalog.getByLabel('Filter by stack').selectOption('React / Express / PostgreSQL');
  await catalog.getByLabel('Filter by deployment').selectOption('Docker Compose');
  assert.equal(await catalog.getByRole('button', { name: /Inventory Operations/ }).count(), 1);
  assert.equal(await catalog.getByRole('button', { name: /Incident Response/ }).count(), 0);
  await catalog.getByRole('button', { name: /Inventory Operations/ }).click();
  await waitForConfigurationFocus();
  assert.equal(new URL(page.url()).searchParams.get('configuration'), 'inventory-docker-auth');
  const presets = page.getByRole('group', { name: 'Tested configurations' });
  await presets.getByRole('button', { name: /Local Node.js/ }).press('Enter');
  assert.equal(new URL(page.url()).searchParams.get('configuration'), 'inventory-local-auth');
  await followHeader(page, 'Browse starters');
  await catalog.getByRole('searchbox').fill('incidents');
  await catalog.getByText('No starters match this search.').waitFor();
  await catalog.getByRole('button', { name: 'Clear filters' }).click();
  await catalog.getByLabel('Filter by domain').selectOption('Retail');
  await catalog.getByRole('button', { name: /Grocery Management System/ }).waitFor();
  await catalog.getByRole('button', { name: /Retail E-commerce/ }).waitFor();
  await catalog.getByLabel('Filter by workflow').selectOption('Grocery inventory');
  assert.equal(await catalog.getByRole('button', { name: /Retail E-commerce/ }).count(), 0);
  await catalog.getByRole('button', { name: 'Clear filters' }).click();
  await catalog.getByLabel('Filter by domain').selectOption('Human resources');
  await catalog.getByRole('button', { name: /Employee Management System/ }).waitFor();
  await catalog.getByRole('button', { name: 'Clear filters' }).click();
  await catalog.getByRole('button', { name: /Task Tracker/ }).waitFor();
  const pages = catalog.getByRole('navigation', { name: 'Catalog pages' });
  if (await pages.count()) {
    await pages.getByRole('button', { name: 'Next' }).press('Enter');
    await pages.getByRole('status').filter({ hasText: /Page 2 of/ }).waitFor();
    await pages.getByRole('button', { name: 'Previous' }).press('Enter');
    await catalog.getByRole('button', { name: /Task Tracker/ }).waitFor();
  }

  async function find(brief, expected, path, incompatible = true) {
    if (!new URL(page.url()).pathname.endsWith('/catalog/')) await followHeader(page, 'Browse starters');
    await page.getByRole('textbox', { name: 'Project brief', exact: true }).fill(brief);
    await page.getByRole('button', { name: 'Find starters' }).click();
    const card = page.getByRole('button', { name: expected });
    await assertRecommended(card);
    await card.click();
    await waitForConfigurationFocus();
    if (incompatible === null) {
      const panel = page.locator('.configuration-controls');
      await panel.getByRole('heading', { name: 'Tech Stack' }).waitFor();
      await panel.locator('.tech-stack').getByText('Docker Compose', { exact: true }).waitFor();
      assert.equal(await panel.locator('select, .fixed').count(), 0);
      assert.ok(await panel.getByLabel('Project name').isEditable());
    }
    else assert.equal(await page.locator('.options').getByRole('option', { name: incompatible ? 'Docker Compose (incompatible)' : 'Docker Compose', exact: true }).isDisabled(), incompatible);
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
    return entries;
  }

  await find('A checklist and task tracker for my team', /Task Tracker/, 'tracker-local');
  await presets.getByRole('button', { name: /Docker Compose.*Better Auth/ }).press('Enter');
  assert.equal(new URL(page.url()).searchParams.get('configuration'), 'tracker-docker-auth');
  const runPanel = page.getByRole('region', { name: 'Run your project' });
  assert.equal(await runPanel.count(),1);
  await runPanel.getByText('Docker with Compose', { exact: true }).waitFor();
  await runPanel.getByText(/Copy-Item/).waitFor();
  await runPanel.getByLabel('Operating system').selectOption('Linux');
  await runPanel.getByText('cp -i .env.example .env').waitFor();
  assert.match(await runPanel.innerText(), /BETTER_AUTH_SECRET/);
  await presets.getByRole('button', { name: /Local Node.js SQLite.*No sign-in/ }).press('Enter');
  await page.getByLabel('Authentication', { exact: true }).selectOption({ label: 'Better Auth' });
  await page.getByLabel('Deployment', { exact: true }).selectOption({ label: 'Docker Compose' });
  assert.equal(await page.getByRole('option', { name: 'None (incompatible)' }).isDisabled(), true);
  await find('A campus knowledge base and help desk', /Help Desk/, 'help-desk-local');
  await page.getByLabel('Chatbot').selectOption({ label: 'Article Q&A' });
  await page.getByLabel('Deployment', { exact: true }).selectOption({ label: 'Docker Compose' });
  assert.equal(await page.getByRole('option', { name: 'None (incompatible)' }).isDisabled(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorkspaceTasks(page);
  await page.getByLabel('Relevant area').selectOption('article-answers');
  await page.getByLabel('Remaining task').fill('Add article links to matched answers.');
  await page.getByLabel('Acceptance checks (optional, one per line)').fill('Matches link to the source article.');
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('button', { name: 'Copy task instructions', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Edit task 1' }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'remaining-task');
  assert.equal(await page.getByLabel('Remaining task').inputValue(), 'Add article links to matched answers.');
  const checkInput = page.getByLabel('Acceptance checks (optional, one per line)');
  await checkInput.fill('a'.repeat(300));
  assert.equal(await page.getByRole('button', { name: 'Update task' }).isEnabled(), true);
  await checkInput.press('End');
  await checkInput.press('a');
  assert.equal((await checkInput.inputValue()).length, 301);
  await page.getByRole('alert').filter({ hasText: /at most 300 characters/ }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Update task' }).isDisabled());
  await page.getByLabel('Acceptance checks (optional, one per line)').fill('Matches link to the source article.\nNo match keeps the existing fallback.');
  await page.getByRole('button', { name: 'Update task' }).click();
  await page.getByRole('button', { name: 'Preview AGENTS.md' }).click();
  await page.getByLabel('AGENTS.md preview').waitFor();
  await page.getByRole('link', { name: 'Return to download' }).click();
  await page.getByLabel('Deployment', { exact: true }).selectOption({ label: 'Local Node.js' });
  await openWorkspaceTasks(page);
  await page.getByText('Add article links to matched answers.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Estimate input tokens' }).click();
  await page.getByText(/handoff input tokens/).waitFor();
  await page.getByRole('link', { name: 'Return to download' }).click();
  const [handoff] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click(),
  ]);
  const handoffFiles = unzipSync(await readFile(await handoff.path()));
  const delta = strFromU8(handoffFiles['prompts/task-1.md']);
  assert.match(delta, /Add article links to matched answers/);
  assert.match(delta, /Matches link to the source article/);
  assert.match(delta, /No match keeps the existing fallback/);
  assert.match(delta, /help-desk\/chatbot\.mjs/);
  assert.doesNotMatch(delta, /A campus knowledge base/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const benchmark = await page.request.get(new URL(await page.getByRole('link', { name: 'Offline benchmark results' }).getAttribute('href'), origin).href);
  assert.equal(benchmark.status(), 200);
  assert.equal((await benchmark.json()).encoding, 'o200k_base');
  await followHeader(page, 'Browse starters');
  await page.getByRole('searchbox', { name: 'Search starters' }).fill('unrelated');
  await page.getByText('No starters match this search.').waitFor();
  await page.getByRole('searchbox', { name: 'Search starters' }).clear();
  await page.goBack();
  await openWorkspaceTasks(page);
  await page.getByLabel('Remaining task').fill('PRIVATE UNREVIEWED DRAFT');
  await followHeader(page, 'Browse starters');
  await page.getByRole('button', { name: /Task Tracker/ }).click();
  await page.getByRole('button', { name: 'Stay here' }).press('Enter');
  await page.getByRole('heading', { name: 'Browse starters', exact: true }).waitFor();
  await page.getByRole('button', { name: /Task Tracker/ }).click();
  await page.getByRole('button', { name: 'Keep tasks and switch' }).press('Enter');
  await waitForConfigurationFocus();
  const downloadButton = page.getByRole('button', { name: 'Download project ZIP' });
  assert.ok(await downloadButton.isDisabled());
  await page.getByRole('status').filter({ hasText: 'Review carried tasks' }).getByRole('link', { name: 'My workspace' }).click();
  await page.getByRole('button', { name: 'Confirm task 1 for this configuration' }).press('Enter');
  await page.getByRole('link', { name: 'Return to download' }).click();
  const [carried] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const carriedFiles = unzipSync(await readFile(await carried.path()));
  assert.match(strFromU8(carriedFiles['prompts/task-1.md']), /tracker\/server\.mjs/);
  for (const bytes of Object.values(carriedFiles)) assert.doesNotMatch(strFromU8(bytes), /PRIVATE UNREVIEWED DRAFT/);
  const feedback = await page.getByRole('link', { name: 'Give feedback on this configuration' }).getAttribute('href');
  assert.deepEqual(Object.fromEntries(new URL(feedback).searchParams), {
    template: 'usability-feedback.yml', release_version: `v${packageInfo.version}`, configuration: 'tracker-local',
  });
  await followHeader(page, 'Browse starters');
  await page.getByRole('button', { name: /Help Desk/ }).click();
  await page.getByRole('button', { name: 'Discard tasks and switch' }).press('Enter');
  await waitForConfigurationFocus();
  await openWorkspaceTasks(page);
  assert.equal(await page.getByRole('list', { name: 'Reviewed tasks' }).count(), 0);
  assert.equal(await page.getByLabel('Remaining task').inputValue(), '');
  assert.ok(!requested.some((path) => /\/assets\/(assignments-|events-|lending-|volunteers-)/.test(path)));
  await find('Collect private student submissions for coursework and review feedback', /Assignment Review/, 'assignments-docker-auth', null);
  await find('Event registration with attendee capacity and an ordered waitlist', /Event Registration/, 'events-docker-auth', null);
  await find('Equipment lending with asset tags and overdue loans', /Equipment Lending/, 'lending-docker-auth', null);
  await find('Volunteer scheduling with signup limits and shift coverage', /Volunteer Scheduling/, 'volunteers-docker-auth', null);
  await find('An internal tool for expense approval and a review queue', /Approval Requests/, 'approvals-local-auth', false);
  await page.getByLabel('Deployment', { exact: true }).selectOption({ label: 'Docker Compose' });
  await page.locator('.run-commands').getByText('docker compose up --build -d', { exact: true }).waitFor();
  assert.ok(!requested.some((path) => /\/assets\/supplier-quotes-/.test(path)));
  const quoteFiles = await find('A supplier quote comparison workspace for competing quotes', /Supplier Quote Comparison/, 'supplier-quotes-docker-auth', null);
  assert.ok(quoteFiles['supplier-quotes/migrations/001-supplier-quotes.sql']);
  const quoteGuide = strFromU8(quoteFiles['AGENTS.md']);
  assert.match(quoteGuide, /Requester-owned purchase requests/);
  assert.match(quoteGuide, /supplier-quotes\/client\.tsx/);
  assert.match(quoteGuide, /supplier-quotes\/server\.mjs/);
  assert.match(quoteGuide, /npm test/);
  assert.match(strFromU8(quoteFiles['README.md']), /docker compose exec app node ops\/seed-demo\.mjs supplier-quotes/);
  await find('Warehouse stock and atomic inventory transfers', /Inventory Operations/, 'inventory-local-auth', false);
  assert.ok(!requested.some((path) => /\/assets\/plant-care-/.test(path)));
  const careFiles = await find('Recurring plant care rounds with watering schedules', /Plant Care Rounds/, 'plant-care-docker-auth', null);
  assert.ok(careFiles['plant-care/migrations/001-plant-care.sql']);
  const guide = strFromU8(careFiles['AGENTS.md']);
  assert.match(guide, /Coordinator-managed recurring plant schedules/);
  assert.match(guide, /plant-care\/client\.tsx/);
  assert.match(guide, /plant-care\/server\.mjs/);
  assert.match(guide, /npm test/);
  assert.ok(!requested.some((path) => /\/assets\/(grocery-|retail-|employees-)/.test(path)));
  for (const [brief, name, kind, working] of [
    ['A grocery management system with expiry lots and grocery checkout', /Grocery Management System/, 'grocery', /first-expiring allocation/],
    ['Retail e-commerce with a shopping cart and retail fulfillment', /Retail E-commerce/, 'retail', /stock reservation/],
    ['Employee management system with an employee directory and leave approvals', /Employee Management System/, 'employees', /entitlement journal/],
    ['Real-time team chat with private channels and direct messages', /Real-time Team Chat/, 'chat', /typing, replies, unread counts/],
  ]) {
    const files = await find(brief, name, `${kind}-docker-auth`, null);
    assert.ok(files[`${kind}/migrations/001-${kind}.sql`]);
    assert.match(strFromU8(files['AGENTS.md']), working);
    if (kind === 'grocery') {
      assert.ok(files['grocery/migrations/002-purchasing.sql']);
      assert.ok(files['grocery/purchasing-view.tsx']);
      assert.match(strFromU8(files['AGENTS.md']), /partial deliveries/);
    }
    if (kind === 'employees') {
      assert.ok(files['employees/migrations/002-attendance.sql']);
      assert.ok(files['employees/style.css']);
      assert.match(strFromU8(files['AGENTS.md']), /role-scoped attendance/);
    }
  }
  assert.ok(!requested.some((path) => /\/assets\/(print-jobs-|translation-review-)/.test(path)));
  const printFiles = await find('Create print shop job tickets for operators to claim', /Print Shop Job Tickets/, 'print-jobs-docker-auth', null);
  assert.match(strFromU8(printFiles['AGENTS.md']), /exclusive operator claims/);
  assert.ok(printFiles['print-jobs/migrations/001-print-jobs.sql']);
  const translationFiles = await find('A translation review queue with revision feedback', /Translation Review Queue/, 'translation-review-docker-auth', null);
  assert.match(strFromU8(translationFiles['AGENTS.md']), /revision-linked feedback/);
  assert.ok(translationFiles['translation-review/migrations/001-translation-review.sql']);
  const incidentFiles = await find('Incident response with an incident timeline', /Incident Response/, 'incidents-local-auth', false);
  assert.equal(new URL(page.url()).searchParams.get('configuration'), 'incidents-local-auth');
  assert.equal(new URL(page.url()).searchParams.size, 1);

  const beforeOutage = requested.length;
  await page.route('**/api/v1/status', (route) => route.fulfill({
    status: 503, json: { error: 'Saved projects are temporarily unavailable.' },
  }));
  await followHeader(page, 'My workspace');
  await page.getByText('Cloud projects are unavailable here. You can still save and download projects in this browser.', { exact: false }).waitFor();
  const [offlineDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download work locally' }).click()]);
  assert.equal(offlineDownload.suggestedFilename(), 'incidents-local-auth.zip');
  assert.deepEqual(unzipSync(await readFile(await offlineDownload.path())), incidentFiles);
  assert.deepEqual(requested.slice(beforeOutage).filter((path) => path.startsWith('/api/')), ['/api/v1/status']);
  const baseline = new Map(Object.entries(JSON.parse(await readFile(new URL('./baselines/tracker-local.json', import.meta.url), 'utf8'))));
  const custom = await stampProject(baseline);
  custom.set('tracker/client.tsx', `${baseline.get('tracker/client.tsx')}\n// Keep this local edit\n`);
  custom.set('notes.md', 'Keep the team checklist scopes.');
  await openProjectTools(page);
  const importPanel = page.getByRole('region', { name: 'Open existing project' });
  await importPanel.getByLabel('Project ZIP').setInputFiles({ name: 'tracker.zip', mimeType: 'application/zip', buffer: Buffer.from(archiveProject(custom)) });
  await importPanel.getByText('added (1)', { exact: true }).click();
  await importPanel.getByRole('list', { name: 'added files' }).getByText('notes.md').waitFor();
  const upgrade = importPanel.getByRole('button', { name: 'Download upgraded ZIP' });
  assert.ok(await upgrade.isDisabled());
  await importPanel.getByLabel('Resolve tracker/client.tsx').selectOption('local');
  const [upgraded] = await Promise.all([page.waitForEvent('download'), upgrade.click()]);
  const upgradeFiles = unzipSync(await readFile(await upgraded.path()));
  assert.match(strFromU8(upgradeFiles['tracker/client.tsx']), /Keep this local edit/);
  assert.equal(JSON.parse(strFromU8(upgradeFiles['project.json'])).schemaVersion, 2);
  await importPanel.getByLabel('Remaining task').fill('Add a view for overdue project tasks.');
  await importPanel.getByLabel('Optional excerpts').selectOption('notes.md');
  await importPanel.getByRole('button', { name: 'Preview resume handoff' }).click();
  assert.match(await importPanel.getByLabel('Resume handoff preview').innerText(), /Keep the team checklist scopes/);
  await importPanel.getByRole('button', { name: 'Close project' }).click();

  await page.goto(new URL('?configuration=inventory-docker-auth', origin).href);
  await page.getByRole('heading', { name: 'Configure Inventory Operations' }).waitFor();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy configuration link' }).click();
  await page.getByText('Configuration link copied.').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), new URL('build/?configuration=inventory-docker-auth', origin).href);
  await page.getByRole('button', { name: 'Preview file tree' }).click();
  assert.match(await page.getByLabel('Archive file tree').innerText(), /inventory\/server\.mjs/);
  const preview = page.getByRole('img', { name: 'Inventory Operations showing stock balances and movement history' });
  await preview.scrollIntoViewIfNeeded();
  assert.ok(await preview.evaluate(async (image) => { await image.decode(); return image.naturalWidth > 0; }));
  const unavailable = await browser.newPage({ reducedMotion: 'reduce' });
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  await unavailable.route('**/assets/tracker-*.js', async (route) => { await waiting; await route.abort(); });
  try {
    await unavailable.goto(new URL('?configuration=tracker-local', origin).href);
    await unavailable.getByRole('button', { name: 'Download project ZIP' }).click();
    await unavailable.getByRole('status').filter({ hasText: 'Building the ZIP in your browser' }).waitFor();
    assert.ok(await unavailable.getByRole('button', { name: 'Preparing ZIP…' }).isDisabled());
  } finally { release(); }
  await unavailable.getByRole('alert').filter({ hasText: 'Unable to prepare the project' }).waitFor();
  assert.ok(await unavailable.getByRole('button', { name: 'Download project ZIP' }).isEnabled());
  await unavailable.close();
  if (process.env.PORTFOLIO_SCREENSHOT_DIR) {
    const { mkdir } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const output = process.env.PORTFOLIO_SCREENSHOT_DIR;
    await mkdir(output, { recursive: true });
    await page.goto(origin);
    await page.screenshot({ path: join(output, 'builder-mobile.png'), fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(new URL('?configuration=inventory-docker-auth', origin).href);
    await page.getByRole('img', { name: /Inventory Operations showing stock balances/ }).evaluate((image) => image.decode());
    await page.screenshot({ path: join(output, 'builder-desktop.png'), fullPage: true, animations: 'disabled' });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
});

for (const forceZip of [false, true]) test(`download, edit, reopen a project, and restore a reviewed handoff without network writes (${forceZip ? 'ZIP fallback' : 'native picker'})`, { timeout: 55_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 390, height: 844 } });
  if (forceZip) await page.addInitScript(() => {
    Object.defineProperty(HTMLInputElement.prototype, 'webkitdirectory', { configurable: true, get: () => undefined });
  });
  const api = [];
  page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/')) api.push(request.method() + ' ' + request.url()); });
  await page.goto(`${origin}?configuration=tracker-local`);
  await openWorkspaceTasks(page);
  await page.getByLabel('Remaining task').fill('Filter overdue tasks by owner');
  await page.getByLabel('Acceptance checks (optional, one per line)').fill('Show only the selected owner’s tasks.');
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('link', { name: 'Return to download' }).click();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click()]);
  const files = unzipSync(await readFile(await zip.path()));
  const root = await mkdtemp(join(tmpdir(), 'starter-resume-folder-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [path, contents] of Object.entries(files)) {
    const destination = join(root, path);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, contents);
  }
  const localEdit = '// Reviewed local change';
  const client = join(root, 'tracker', 'client.tsx');
  await writeFile(client, `${localEdit}\n${strFromU8(files['tracker/client.tsx'])}`);
  await writeFile(join(root, '.env'), 'PRIVATE_MEASUREMENT=not-in-context');
  for (const name of ['alpha', 'beta', 'gamma']) {
    const content = Array.from({ length: 15 }, (_, index) => createHash('sha512').update(`${name}${index}`).digest('hex')).join('\n');
    await writeFile(join(root, `${name}.txt`), content);
  }
  await openProjectTools(page);
  const panel = page.getByRole('region', { name: 'Open existing project' });
  const folderPicker = await page.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    return input.webkitdirectory === true;
  });
  async function reopen() {
    const edited = new Map(Object.entries(files));
    edited.set('tracker/client.tsx', await readFile(client));
    for (const name of ['alpha.txt', 'beta.txt', 'gamma.txt']) edited.set(name, await readFile(join(root, name)));
    if (folderPicker) {
      const input = panel.getByLabel('Project folder');
      if (process.platform === 'win32' && !process.env.PLAYWRIGHT_SIMULATE_FOLDER_PICKER) {
        await input.setInputFiles(root);
      } else {
        // Headless Linux CDP does not consistently dispatch the directory input event.
        edited.set('.env', await readFile(join(root, '.env')));
        const entries = [...edited].map(([path, bytes]) => ({ path, bytes: Array.from(bytes) }));
        await input.evaluate((node, files) => {
          const transfer = new DataTransfer();
          for (const { path, bytes } of files) {
            const file = new File([Uint8Array.from(bytes)], path.split('/').at(-1));
            Object.defineProperty(file, 'webkitRelativePath', { value: `edited-project/${path}` });
            transfer.items.add(file);
          }
          node.files = transfer.files;
          node.dispatchEvent(new Event('change', { bubbles: true }));
        }, entries);
      }
      return;
    }
    await panel.getByText('This browser supports ZIP import for existing projects.', { exact: true }).waitFor();
    await panel.getByLabel('Project ZIP').setInputFiles({ name: 'edited-project.zip', mimeType: 'application/zip',
      buffer: Buffer.from(archiveProject(edited)) });
  }
  await reopen();
  if (folderPicker) {
    await panel.getByText('Skipped files', { exact: true }).click();
    await panel.getByText('.env', { exact: true }).waitFor();
  }
  await panel.getByText('Preview changed lines', { exact: true }).click();
  await panel.getByText(/\+ \/\/ Reviewed local change/).waitFor();
  assert.equal(await panel.getByLabel('Remaining task').inputValue(), 'Filter overdue tasks by owner');
  assert.match(await panel.getByLabel('Acceptance checks, one per line').inputValue(), /selected owner/);
  const optional = panel.getByLabel('Optional excerpts');
  await optional.selectOption(['alpha.txt','beta.txt','gamma.txt']);
  await panel.getByLabel('Handoff input budget').selectOption('2000');
  await panel.getByRole('button', { name: 'Preview resume handoff' }).click();
  await panel.getByText(/Raise the budget or remove context/).waitFor();
  assert.ok(await panel.getByRole('button', { name: 'Download handoff ZIP' }).isDisabled());
  await optional.selectOption('tracker/client.tsx');
  await panel.getByText('Review tracker/client.tsx', { exact: true }).click();
  await panel.getByLabel('Context for tracker/client.tsx').selectOption('diff');
  await panel.getByText('Resume checkpoint', { exact: true }).click();
  const [checkpoint] = await Promise.all([page.waitForEvent('download'),
    panel.getByRole('button', { name: 'Download resume checkpoint' }).click()]);
  const checkpointPath = await checkpoint.path();
  assert.doesNotMatch(await readFile(checkpointPath, 'utf8'), /Reviewed local change|PRIVATE_MEASUREMENT/);
  await page.reload();
  await page.setViewportSize({ width: 1280, height: 800 });
  await writeFile(client, '// Changed after checkpoint\n' + strFromU8(files['tracker/client.tsx']));
  await openProjectTools(page);
  await reopen();
  await panel.getByText('Resume checkpoint', { exact: true }).click();
  await panel.getByLabel('Open checkpoint').setInputFiles({ name: 'resume.json', mimeType: 'application/json', buffer: await readFile(checkpointPath) });
  await panel.getByRole('list', { name: 'Selections that need review' }).getByText(/File changed/).waitFor();
  assert.deepEqual(await optional.evaluate((node) => Array.from(node.selectedOptions, ({ value }) => value)), []);
  await optional.selectOption('tracker/client.tsx');
  await panel.getByRole('button', { name: 'Preview resume handoff' }).click();
  const prompt = await panel.getByLabel('Resume handoff preview').textContent();
  const [handoffZip] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Download handoff ZIP' }).click()]);
  const handoff = unzipSync(await readFile(await handoffZip.path()));
  assert.equal(Object.values(handoff).map((bytes) => strFromU8(bytes)).join('\n\n'), prompt);
  assert.match(prompt, /Changed after checkpoint/);
  assert.doesNotMatch(prompt, /PRIVATE_MEASUREMENT|Reviewed local change/);
  assert.deepEqual(api, [workspaceStatus(origin)]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('delivery plans preserve the next task and invalidate dependent checks after reopening', { timeout: 60_000 }, async (t) => {
  const origin = await previewOrigin(t,'/ai-starter-kits/');
  const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({acceptDownloads:true,viewport:{width:390,height:844}});
  const requests = [];
  page.on('request',(request) => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.method() + ' ' + request.url()); });
  await page.goto(new URL('build/?configuration=tracker-local',origin).href);
  await openWorkspaceTasks(page);
  const initial = 'Show the status filter before the list';
  const followup = 'Remember the current filter on reload';
  for (const [task,check] of [[initial,'Keyboard focus reaches the filter first.'],[followup,'Reload retains the selected filter.']]) {
    await page.getByLabel('Remaining task',{exact:true}).fill(task);
    await page.getByLabel('Acceptance checks (optional, one per line)').fill(check);
    await page.getByRole('button',{name:'Add task'}).click();
  }
  const plan = page.getByRole('region',{name:'Delivery plan'});
  const choose = async (text) => plan.getByLabel('Delivery task').selectOption(await plan.getByRole('option',{name:new RegExp(text)}).getAttribute('value'));
  const prerequisites = plan.getByRole('group',{name:'Prerequisites'});
  await choose(followup);
  await prerequisites.getByRole('checkbox',{name:initial}).check();
  await plan.getByText('Task status · Blocked',{exact:true}).waitFor();
  const previewButton = page.getByRole('button',{name:'Preview prompt'});
  assert.ok(await previewButton.isDisabled());
  // The selected follow-up is blocked. All exported entry points must agree on the first task.
  const blockedDownload=page.waitForEvent('download');
  await page.getByRole('link', { name: 'Return to download' }).click();
  await page.getByRole('button',{name:'Download project ZIP'}).click();
  const blockedFiles=unzipSync(await readFile(await (await blockedDownload).path()));
  for(const file of ['NEXT_TASK.md','PROJECT.md','PROJECT_PLAN.md']){
    assert.ok(strFromU8(blockedFiles[file]).includes('prompts/task-1.md'),file);
  }
  const blockedPlan=JSON.parse(strFromU8(blockedFiles['DELIVERY_PLAN.json']));
  assert.equal(blockedPlan.selected,blockedPlan.tasks[0].id);
  await openWorkspaceTasks(page);
  await choose(initial);
  await prerequisites.getByRole('checkbox',{name:followup}).click();
  await plan.getByRole('alert').filter({hasText:'form a cycle'}).waitFor();
  await plan.getByText('Verification evidence',{exact:true}).click();
  await plan.getByText('tests/starter.test.mjs',{exact:true}).waitFor();
  await plan.getByLabel(/Outcome for check 1/).selectOption('passed');
  await plan.getByLabel('Reviewer notes').fill('Tested manually in a private browser');
  await plan.getByText('Task status · Verified by you',{exact:true}).waitFor();
  await choose(followup);
  await plan.getByText('Task status · Ready',{exact:true}).waitFor();
  await page.locator('.task-preview summary').filter({hasText:'Advanced options'}).click();
  await page.getByRole('button',{name:'Choose source excerpts'}).click();
  const excerpts = page.getByRole('group',{name:'Optional starter excerpts'});
  await excerpts.getByText('tracker/client.tsx',{exact:true}).click();
  await excerpts.getByRole('checkbox',{name:'Include tracker/client.tsx'}).check();
  await previewButton.click();
  const preview = await page.getByLabel('Selected task prompt').textContent();
  assert.match(preview,/Reload retains the selected filter/);
  assert.match(preview,/Selected file excerpts/);
  assert.doesNotMatch(preview,/private browser/);
  const promptDownload = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download selected handoff'}).click();
  const promptFiles = unzipSync(await readFile(await (await promptDownload).path()));
  assert.equal(strFromU8(promptFiles['prompts/task-2.md']),preview);
  const projectDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Return to download' }).click();
  await page.getByRole('button',{name:'Download project ZIP'}).click();
  const projectZip = await readFile(await (await projectDownload).path());
  const projectFiles = unzipSync(projectZip);
  const recorded = JSON.parse(strFromU8(projectFiles['DELIVERY_PLAN.json']));
  assert.equal(recorded.selected,recorded.tasks[1].id);
  assert.deepEqual(recorded.tasks[0].outcomes,['passed']);
  await page.goto(new URL('open/',origin).href);
  await page.getByLabel('Project ZIP').setInputFiles({name:'project.zip',mimeType:'application/zip',buffer:projectZip});
  await page.getByText('Project files match the verified starter baseline.').waitFor();
  assert.equal(await page.getByLabel('Remaining task',{exact:true}).inputValue(),followup);
  assert.equal(await plan.getByLabel('Delivery task').inputValue(),recorded.selected);
  await page.getByText('Resume checkpoint',{exact:true}).click();
  const checkpointDownload = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download resume checkpoint'}).click();
  const checkpoint = await readFile(await (await checkpointDownload).path());
  assert.equal(JSON.parse(checkpoint).schemaVersion,2);
  delete projectFiles['DELIVERY_PLAN.json'];
  await page.reload();
  await page.getByLabel('Project ZIP').setInputFiles({name:'legacy.zip',mimeType:'application/zip',
    buffer:Buffer.from(archiveProject(new Map(Object.entries(projectFiles))))});
  await page.getByText('Resume checkpoint',{exact:true}).click();
  await page.getByLabel('Open checkpoint').setInputFiles({name:'checkpoint.json',mimeType:'application/json',buffer:checkpoint});
  await plan.getByRole('option',{name:/Remember the current filter on reload.*Ready/}).waitFor({state:'attached'});
  assert.equal(await plan.getByLabel('Delivery task').inputValue(),recorded.selected);
  await choose(initial);
  await plan.getByText('Revise delivery task',{exact:true}).click();
  await plan.getByRole('button',{name:'Edit task definition'}).click();
  await plan.getByLabel('Task acceptance checks').fill('The filter remains first on small screens.');
  await plan.getByRole('button',{name:'Save definition'}).click();
  await choose(followup);
  await plan.getByText('Task status · Blocked',{exact:true}).waitFor();
  assert.deepEqual(requests, [workspaceStatus(origin), workspaceStatus(origin)]);
});

test('documentation is linkable and keeps the builder draft when going back', { timeout: 30_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(8000);
  const builderUrl = new URL('build/?configuration=tracker-docker-auth', origin).href;
  const docsUrl = new URL('docs/', origin).href;
  const quickstartUrl = new URL('#docs-quickstart', docsUrl).href;
  const brief = page.getByRole('textbox', { name: 'Project brief', exact: true });

  const task = page.getByRole('textbox', { name: 'Remaining task', exact: true });
  const docs = page.getByRole('heading', { name: 'Documentation', level: 1, exact: true });
  const quickstart = page.getByRole('heading', { name: 'Quickstart', level: 2, exact: true });

  await page.goto(new URL('catalog/', origin).href);
  await brief.fill('A private project brief');
  await page.getByRole('button', { name: 'Task Tracker', exact: true }).click();
  await page.getByRole('button', { name: /Docker Compose.*Better Auth/ }).click();
  await openWorkspaceTasks(page);
  await task.fill('Draft a keyboard shortcut for the task list.');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await navigation.getByRole('link', { name: 'Documentation', exact: true }).press('Enter');
  await page.waitForURL(docsUrl);
  await docs.waitFor();

  const topics = page.getByRole('navigation', { name: 'Documentation sections' });
  await topics.getByRole('link', { name: 'Quickstart', exact: true }).press('Enter');
  await page.waitForURL(quickstartUrl);
  await quickstart.waitFor();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy Local Node.js commands', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Commands copied.' }).waitFor();
  const commands = await page.evaluate(() => navigator.clipboard.readText());
  assert.deepEqual(commands.split(/\r?\n/), ['npm ci', 'npm run build', 'npm start']);

  await page.goBack();
  await page.waitForURL(docsUrl);
  await docs.waitFor();
  await page.goBack();
  await page.locator('summary').filter({ hasText: /^Project tasks for / }).click();
  assert.equal(await task.inputValue(), 'Draft a keyboard shortcut for the task list.');
  await page.goBack();
  await page.waitForURL(builderUrl);
  await page.getByRole('heading', { name: 'Configure Task Tracker', exact: true }).waitFor();

  await followHeader(page, 'Browse starters');
  assert.equal(await brief.inputValue(), 'A private project brief');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(quickstartUrl);
  await docs.waitFor();
  await quickstart.waitFor();
  await page.waitForFunction(() => {
    const heading = document.querySelector('#docs-quickstart h2')?.getBoundingClientRect();
    return heading && heading.top >= 0 && heading.bottom <= innerHeight;
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const catalogLink = page.locator('#documentation').getByRole('link', { name: 'Browse starters', exact: true });
  await catalogLink.click();
  await page.getByRole('region', { name: 'Browse starters' }).waitFor();
  assert.equal(page.url(), new URL('catalog/', origin).href);
});

test('audience shelves, reviewed brief, and exact handoff work without a live API', { timeout: 50_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await page.route('**/api/v1/community/status', (route) => route.fulfill({ status: 503 }));
  await page.goto(new URL('catalog/', origin).href);
  const catalog = page.getByRole('region', { name: 'Browse starters' });
  await catalog.getByRole('button', { name: 'Filters', exact: true }).press('Enter');
  await catalog.getByLabel('Filter by genre').selectOption('Data & Reporting');
  await catalog.getByLabel('Filter by audience').selectOption('Independent Developers');
  await catalog.getByRole('searchbox').fill('duplicate');
  await catalog.getByRole('button', { name: 'CSV Data Review Workbench' }).waitFor();
  await catalog.getByLabel('Filter by audience').selectOption('Small Teams');
  await catalog.getByRole('button', { name: 'CSV Data Review Workbench' }).waitFor();
  await catalog.getByRole('button', { name: 'Clear filters' }).click();
  const brief = page.getByLabel('Project brief', { exact: true });
  const find = page.getByRole('button', { name: 'Find starters' });
  await brief.fill('A moon phase wallpaper');
  await find.click();
  await catalog.getByText(/No strong match/).waitFor();
  await brief.fill('A study planner for assignment deadlines\nAdd a printable weekly view\nPRIVATE UNCLASSIFIED NOTE');
  await find.click();
  const starter = catalog.getByRole('button', { name: 'Study Planner' });
  await assertRecommended(starter);
  assert.match(await starter.getAttribute('aria-describedby'), /score-study-planner/);
  assert.match(await page.locator('#score-study-planner').getAttribute('title'), /Quality score · \d+(?:\.\d)?\/100/);
  await starter.click();
  await page.waitForFunction(() => document.activeElement?.id === 'configure-heading');
  assert.equal(new URL(page.url()).searchParams.get('configuration'), 'study-planner-local');
  const review = page.getByRole('region', { name: 'Starter fit report' });
  await review.getByLabel('Requirement 1').selectOption('Already included');
  await review.getByRole('combobox', { name: /^Requirement 2\b/ }).selectOption('Needs implementation');
  await review.getByRole('button', { name: 'Use requirement 2 as a task' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'remaining-task');
  assert.equal(await page.getByLabel('Remaining task').inputValue(), 'Add a printable weekly view');
  await page.getByRole('button', { name: 'Add task' }).click();
  const prompt = await page.getByLabel('Selected task prompt').textContent();
  await page.getByRole('button', {name:'Review project and first prompt'}).click();
  await page.getByText('Preview PROJECT.md',{exact:true}).click();
  await page.getByText('Review the change and acceptance checks',{exact:true}).click();
  assert.equal(await page.getByLabel('Task in project ZIP').textContent(),prompt);
  const launch = await page.getByLabel('First prompt for your AI agent').inputValue();
  assert.match(launch,/PROJECT.md and AGENTS.md/);
  assert.ok(launch.includes('prompts/task-1.md') && launch.length < prompt.length);
  const overview = await page.getByText('Preview PROJECT.md',{exact:true}).locator('..').locator('pre').textContent();
  await page.getByRole('status').filter({ hasText: /estimated input tokens for this guide and task/ }).waitFor();
  const [taskDownload] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download selected handoff' }).click(),
  ]);
  const taskFiles = unzipSync(await readFile(await taskDownload.path()));
  assert.deepEqual(Object.keys(taskFiles).sort(), ['AGENTS.md', 'prompts/task-1.md']);
  assert.equal(strFromU8(taskFiles['prompts/task-1.md']), prompt);
  await page.getByRole('link', { name: 'Return to download' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click(),
  ]);
  const files = unzipSync(await readFile(await download.path()));
  assert.equal(strFromU8(files['prompts/task-1.md']), prompt);
  assert.equal(strFromU8(files['PROJECT.md']),overview);
  assert.doesNotMatch(prompt, /PRIVATE UNCLASSIFIED NOTE|assignment deadlines/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('community gallery shows the reviewed screenshot and downloads the verified ZIP without an API', async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await page.route('**/api/v1/community/status', route => route.fulfill({ status: 503 }));
  await page.goto(new URL('community/', origin).href);
  await page.getByText(/Direct uploads are unavailable/).waitFor();
  const reviewed = page.getByRole('region', { name: 'Repository-reviewed downloads' });
  await reviewed.locator('.catalog-gallery-frame img').evaluate(img => img.decode());
  assert.match(await reviewed.locator('.thumbnail-rating').getAttribute('title'), /^Quality score \u00b7 \d+(?:\.\d)?\/100 /);
  assert.equal(await reviewed.getByText('View breakdown', { exact: true }).count(), 0);
  const expected = (await reviewed.locator('code').textContent()).trim();
  const [curated] = await Promise.all([page.waitForEvent('download'), reviewed.getByRole('link', { name: 'Download ZIP' }).click()]);
  assert.equal(createHash('sha256').update(await readFile(await curated.path())).digest('hex'), expected);
});

test('compare, customize, and resume a project checklist through the local ZIP', { timeout: 50_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await page.goto(new URL('catalog/', origin).href);
  await page.getByLabel('Project brief', { exact: true }).fill('A checklist app. Require Docker. No Docker.');
  await page.getByRole('button', { name: 'Find starters' }).click();
  await page.getByRole('button', { name: 'Compare matches and requirements' }).press('Enter');
  const compare = page.getByRole('region', { name: 'Compare configurations' });
  await compare.getByRole('status').filter({ hasText: /conflicting requirements/ }).waitFor();
  await compare.getByLabel('Match runtime').selectOption('require:no-docker');
  await compare.getByLabel('Match authentication').selectOption('require:anonymous');
  const pickTracker=compare.getByRole('button', { name: 'Use configuration tracker-local', exact: true });
  await pickTracker.click();
  await page.getByRole('group',{name:'Tested configurations'}).getByRole('button',{name:/Docker Compose.*Better Auth/}).click();
  const warning=page.getByText(/This preset does not meet/);
  await warning.waitFor();
  await page.getByRole('button',{name:'Reset to default'}).click();
  await warning.waitFor({state:'hidden'});
  await page.goBack();
  await pickTracker.waitFor();
  await compare.getByLabel('Add to comparison').selectOption('study-planner-local');
  await compare.getByRole('button', { name: 'Add configuration', exact: true }).press('Enter');
  assert.equal(await compare.getByRole('article').count(), 2);
  await compare.getByRole('button', { name: 'Use configuration study-planner-local', exact: true }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'configure-heading');
  assert.equal(new URL(page.url()).search, '?configuration=study-planner-local');
  await page.getByLabel('Project name', { exact: true }).fill('Saturday study project');
  await openWorkspaceTasks(page);
  await page.getByLabel('Remaining task').fill('Print the selected week');
  await page.getByLabel('Acceptance checks (optional, one per line)').fill('The next week is excluded.');
  await page.getByRole('button', { name: 'Add task' }).click();
  for (const text of ['Show weekly totals', 'Add a simple course filter']) {
    await page.getByLabel('Remaining task').fill(text);
    await page.getByRole('button', { name: 'Add task' }).click();
  }
  await page.getByLabel('Task to preview').selectOption('0');
  await page.getByRole('link', { name: 'Return to download' }).click();
  assert.equal(await page.getByRole('heading', { name: 'Build checklist' }).count(), 0);
  assert.equal(await page.getByText('Preview PROJECT_PLAN.md', { exact: true }).count(), 0);
  const [project] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click(),
  ]);
  const path = await project.path();
  const downloadedFiles = unzipSync(await readFile(path));
  const plan = strFromU8(downloadedFiles['PROJECT_PLAN.md']);
  assert.match(plan, /Saturday study project[\s\S]*The next week is excluded/);
  assert.match(plan, /## Setup checklist[\s\S]*- \[ \] Have the required tools ready[\s\S]*npm ci[\s\S]*npm test/);
  assert.doesNotMatch(plan, /No Docker/);
  await openProjectTools(page);
  const inspector = page.getByRole('region', { name: 'Open existing project' });
  await inspector.getByLabel('Project ZIP').setInputFiles(path);
  await inspector.getByText('Project files match the verified starter baseline.').waitFor();
  await inspector.getByText('Recovered build checklist', { exact: true }).click();
  await inspector.getByText(/Pending: Have the required tools ready/).waitFor();
  await inspector.getByText(/Pending: Start the extracted project/).waitFor();
  await inspector.getByRole('button', { name: 'Use next unchecked task' }).click();
  assert.equal(await inspector.getByLabel('Remaining task').inputValue(), 'Print the selected week');
  const revised = new Map(Object.entries(downloadedFiles));
  revised.set('PROJECT_PLAN.md', plan
    .replace('- [ ] Have the required tools ready', '- [x] Have the required tools ready')
    .replace('- [ ] Print the selected week', '- [x] Print the selected week'));
  await inspector.getByLabel('Project ZIP').setInputFiles({ name: 'updated-checklist.zip', mimeType: 'application/zip',
    buffer: Buffer.from(archiveProject(revised)) });
  await inspector.getByText('Project files match the verified starter baseline.').waitFor();
  await inspector.getByText('Recovered build checklist', { exact: true }).click();
  await inspector.getByText(/Completed: Have the required tools ready/).waitFor();
  await inspector.getByText('Completed: Print the selected week', { exact: true }).waitFor();
  await inspector.getByLabel('Next unchecked task').selectOption('Add a simple course filter');
  await inspector.getByRole('button', { name: 'Use next unchecked task' }).click();
  assert.equal(await inspector.getByLabel('Remaining task').inputValue(), 'Add a simple course filter');
  await inspector.getByRole('button', { name: 'Preview resume handoff' }).click();
  assert.match(await inspector.getByLabel('Resume handoff preview').textContent(), /Add a simple course filter/);
  assert.doesNotMatch(await inspector.getByLabel('Resume handoff preview').textContent(), /Print the selected week|Have the required tools ready/);
  const unverified = archiveProject(new Map([['README.md', 'User instructions'], ['main.mjs', 'Reviewed example source'],
    ['notes.md', 'PRIVATE DO NOT INCLUDE']]));
  await inspector.getByLabel('Project ZIP').setInputFiles({ name: 'local.zip', mimeType: 'application/zip', buffer: Buffer.from(unverified) });
  await inspector.getByText(/Read-only inspection/).waitFor();
  await inspector.getByText("Advanced handoff tools",{exact:true}).click();
  await inspector.getByLabel('Remaining task').fill('Add a print view');
  await inspector.getByLabel('Optional excerpts').selectOption('main.mjs');
  await inspector.getByRole('button', { name: 'Preview resume handoff' }).click();
  const preview = await inspector.getByLabel('Resume handoff preview').textContent();
  assert.match(preview, /no verified starter baseline[\s\S]*Reviewed example source/);
  assert.doesNotMatch(preview, /PRIVATE DO NOT INCLUDE|User instructions/);
  assert.equal(await inspector.getByRole('button', { name: 'Download upgraded ZIP' }).count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('a role-based first workflow shows its prerequisites and prepares a focused task', { timeout: 40_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await page.goto(new URL('catalog/', origin).href);
  const brief = page.getByLabel('Project brief', { exact: true });
  const find = page.getByRole('button', { name: 'Find starters' });
  const compare = page.getByRole('region', { name: 'Compare configurations' });
  await brief.fill('Promote waiting attendees for a capacity limited workshop. PostgreSQL. No Docker.');
  await find.click();
  await page.getByRole('button', { name: 'Compare matches and requirements' }).press('Enter');
  await compare.getByRole('status').filter({ hasText: /No tested configuration meets these requirements together/ }).waitFor();
  await compare.getByLabel('Match runtime').selectOption('require:docker');
  const option = compare.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Event Registration', exact: true }) });
  await option.getByText(/3 for the walkthrough · attendee, organizer/).waitFor();
  await option.getByText('BETTER_AUTH_SECRET, POSTGRES_PASSWORD', { exact: true }).waitFor();
  await option.getByText(/Synthetic data can be seeded/).waitFor();
  await option.getByRole('button', { name: 'Use configuration events-docker-auth', exact: true }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'configure-heading');
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click(),
  ]);
  const plan = strFromU8(unzipSync(await readFile(await download.path()))['PROJECT_PLAN.md']);
  assert.match(plan, /Confirm the result: One attendee is confirmed/);
  await openWorkspaceTasks(page);
  await page.getByRole('button', { name: 'Use suggested first task' }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'remaining-task');
  assert.equal(await page.getByLabel('Remaining task').inputValue(), 'Add a capacity summary to the organizer view.');
  await page.getByRole('button', { name: 'Add task' }).click();
  const prompt = await page.getByLabel('Selected task prompt').textContent();
  assert.match(prompt, /events\/client\.tsx[\s\S]*Refresh the counts after a cancellation/);
  assert.doesNotMatch(prompt, /OPERATOR_ID|BETTER_AUTH_SECRET|POSTGRES_PASSWORD|Confirm the result/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('browse-first decision flow shares public filters and keeps walkthroughs and reviewed handoff local', { timeout: 45_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const requests = [];
  page.on('request', (request) => requests.push(request.method() + ' ' + request.url()));
  await page.goto(new URL('catalog/', origin).href);
  const catalog = page.getByRole('region', { name: 'Browse starters' });
  const compare = page.getByRole('region', { name: 'Compare configurations' });
  assert.equal(await compare.count(), 0);
  assert.equal(await page.locator('#compare-heading').count(), 0);
  assert.ok(!requests.some((path) => path.includes('decision-walkthrough')));
  await catalog.getByRole('button', { name: 'Filters', exact: true }).click();
  await catalog.getByLabel('Filter by genre').selectOption('Education');
  await catalog.getByLabel('Filter by audience').selectOption('Students');
  await catalog.getByRole('searchbox').fill('classroom');
  await catalog.getByLabel('Project brief').fill('A classroom quiz. Docker Compose. Add printable score reports. INTERNAL SAMPLE NOTE');
  await catalog.getByRole('button', { name: 'Find starters' }).click();
  assert.equal(await compare.count(), 0);
  const link = new URL(page.url());
  assert.equal(link.searchParams.get('genre'), 'Education');
  assert.equal(link.searchParams.get('audience'), 'Students');
  assert.doesNotMatch(link.href, /classroom|score|INTERNAL/i);
  const shared = await browser.newPage();
  await shared.goto(link.href);
  await shared.getByRole('button', { name: /Filters 2 active/ }).click();
  assert.equal(await shared.getByLabel('Filter by audience').inputValue(), 'Students');
  assert.equal(await shared.getByLabel('Filter by genre').inputValue(), 'Education');
  assert.equal(await shared.getByLabel('Project brief').inputValue(), '');
  await shared.close();
  await catalog.getByRole('button', { name: 'Compare matches and requirements' }).click();
  assert.equal(new URL(page.url()).searchParams.get('genre'), 'Education');
  await compare.getByRole('heading', { name: 'Classroom Quiz', exact: true }).waitFor();
  await compare.getByText('tests/discovery-ops-harness.mjs', { exact: true }).waitFor();
  await compare.getByRole('button', { name: 'Use configuration classroom-quiz-docker-auth' }).click();
  assert.equal(new URL(page.url()).searchParams.get('audience'), 'Students');
  await page.getByRole('heading', { name: 'Configure Classroom Quiz', exact: true }).waitFor();
  const report = page.getByRole('region', { name: 'Starter fit report' });
  assert.equal(await report.getByLabel('Requirement 1').inputValue(), 'Already included');
  await report.getByRole('button', { name: 'Use requirement 3 as a task' }).click();
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('link', { name: 'Return to download' }).click();
  await page.getByRole('button', { name: 'Try sample walkthrough' }).click();
  const quiz = page.getByRole('dialog', { name: 'Classroom Quiz walkthrough' });
  await quiz.getByRole('radio', { name: 'basalt' }).check();
  await quiz.getByRole('button', { name: 'Submit answer' }).click();
  await quiz.getByRole('status').filter({ hasText: '1 of 1 correct' }).waitFor();
  await quiz.getByRole('button', { name: 'Reset sample' }).click();
  assert.equal(await quiz.getByRole('radio', { name: 'basalt' }).isChecked(), false);
  await quiz.getByRole('button', { name: 'Use this starter' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'customize-heading');
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download project ZIP' }).click()]);
  const files = unzipSync(await readFile(await zip.path()));
  assert.match(strFromU8(files['prompts/task-1.md']), /Add printable score reports/);
  assert.doesNotMatch(strFromU8(files['prompts/task-1.md']), /INTERNAL SAMPLE NOTE|Earth science practice/);
  for (const [id, action, expected] of [
    ['study-planner-local', ['Mark session complete'], '30 of 30 planned minutes'],
    ['publishing-desk-docker-auth', ['Request editorial review', 'Approve this revision', 'Publish approved revision'], 'Published · Public view'],
  ]) {
    await page.goto(`${origin}?configuration=${id}`);
    await page.getByRole('button', { name: 'Try sample walkthrough' }).click();
    const walkthrough = page.getByRole('dialog', { name: /walkthrough$/ });
    for (const name of action) await walkthrough.getByRole('button', { name }).click();
    await walkthrough.getByRole('status').filter({ hasText: expected }).waitFor();
    await page.keyboard.press('Escape');
    await walkthrough.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'try-walkthrough');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(requests.filter(path => path.includes('/api/')), [workspaceStatus(origin)]);
});

test('a rejected workspace save can still download the current configuration and reviewed task', { timeout: 35_000 }, async (t) => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ acceptDownloads: true });
  await page.route('**/api/v1/status', (route) => route.fulfill({ json: { savedProjects: true } }));
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: { user: { id: 'test-user' } } }));
  let saves = 0;
  await page.route('**/api/v1/projects', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { projects: [] } });
    saves++;
    return route.fulfill({ status: 503, json: { error: 'Workspace temporarily unavailable.' } });
  });
  await page.goto(new URL('catalog/', origin).href);
  await page.getByLabel('Project brief').fill('PRIVATE BRIEF');
  await page.getByRole('searchbox', { name: 'Search starters' }).fill('Research Reading Library');
  await page.getByRole('button', { name: 'Research Reading Library', exact: true }).click();
  await openWorkspaceTasks(page);
  await page.getByLabel('Remaining task').fill('Add a bibliography export.');
  await page.getByRole('button', { name: 'Add task' }).click();

  const saved = page.getByRole('region', { name: 'Saved projects' });
  await saved.getByLabel('Project name').fill('Local reading library');
  await saved.getByRole('button', { name: 'Save current draft', exact: true }).click();
  await saved.getByRole('alert').filter({ hasText: 'Workspace temporarily unavailable.' }).waitFor();
  const [zip] = await Promise.all([page.waitForEvent('download'), saved.getByRole('button', { name: 'Download work locally' }).click()]);
  assert.equal(saves, 1);
  assert.equal(zip.suggestedFilename(), 'reading-library-local.zip');
  const files = unzipSync(await readFile(await zip.path()));
  assert.match(strFromU8(files['prompts/task-1.md']), /Add a bibliography export/);
  assert.doesNotMatch(strFromU8(files['PROJECT_PLAN.md']), /PRIVATE BRIEF/);
  await followHeader(page, 'Browse starters');
  assert.equal(await page.getByLabel('Project brief').inputValue(), 'PRIVATE BRIEF');
});

test('Grocery live demo runs the storefront, cart, and purchasing entirely in the browser', { timeout: 35_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(new URL('catalog/', origin).href);
  const brief = page.getByRole('textbox', { name: 'Project brief', exact: true });
  await brief.fill('An unsaved grocery brief.');
  await followHeader(page, 'Starter Kits');
  assert.equal(await brief.isVisible(), false);
  const featured = page.getByRole('group', { name: 'Featured starter previews' });
  const featuredDemo = page.getByRole('link', { name: 'Try live demo', exact: true });
  const previous = featured.getByRole('button', { name: 'Previous starter' });
  await previous.press('Enter');
  assert.equal(await featuredDemo.getAttribute('href'), new URL('demo/?starter=chat', origin).href);
  assert.equal(await featured.locator('strong').innerText(), 'Real-time Team Chat');
  await previous.press('Enter');
  assert.equal(await featuredDemo.getAttribute('href'), new URL('demo/?starter=grocery', origin).href);
  const requests = [];
  page.context().on('request', (request) => {
    if (request.resourceType() === 'fetch' || request.resourceType() === 'xhr') requests.push(request.url());
  });
  await featuredDemo.click();
  await page.waitForURL(new URL('demo/?starter=grocery', origin).href);
  assert.equal(page.context().pages().length, 1);
  const demo = page;
  const storefront = demo.getByRole('heading', { name: 'Good food starts here.', level: 1 });
  await storefront.waitFor();
  assert.equal(page.frames().length, 1);
  assert.equal(await page.getByRole('navigation', { name: 'Main navigation' }).isVisible(), false);
  assert.match(await page.locator('html').evaluate((root) => getComputedStyle(root).fontFamily), /system-ui/);
  await demo.locator('.grocery-store-hero-art').evaluate((photo) => photo.decode());
  assert.equal(await demo.getByRole('heading', { name: 'Stock position' }).count(), 0);
  await demo.getByRole('link', { name: 'Shop the market', exact: true }).click();
  await demo.getByRole('heading', { name: 'Shop all groceries', exact: true }).waitFor();
  const marketNavigation = demo.getByRole('navigation', { name: 'Market navigation' });
  await marketNavigation.getByText('Departments', { exact: true }).click();
  await marketNavigation.getByRole('button', { name: 'Produce', exact: true }).click();
  await demo.getByRole('heading', { name: 'Produce', exact: true }).waitFor();
  const search = demo.getByLabel('Find a product', { exact: true });
  await search.fill('ORG-APL');
  await demo.getByRole('button', { name: 'Add Organic Apples to cart', exact: true }).waitFor();
  assert.equal(await demo.getByRole('button', { name: 'Add Greek Yogurt to cart', exact: true }).count(), 0);
  const appleMatch = demo.getByRole('region', { name: 'Product matches' }).getByRole('button', { name: 'View Organic Apples' });
  await appleMatch.waitFor();
  await search.press('ArrowDown');
  assert.equal(await appleMatch.evaluate((match) => match === document.activeElement), true);
  await appleMatch.press('Enter');
  const appleDetails = demo.getByRole('dialog', { name: 'Organic Apples', exact: true });
  await appleDetails.getByText('012345670029', { exact: true }).waitFor();
  await appleDetails.getByRole('button', { name: 'Increase quantity to add' }).click();
  await appleDetails.getByRole('button', { name: 'Add to cart $3.78', exact: true }).click();
  await appleDetails.getByText('2 in your cart', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await appleDetails.waitFor({ state: 'hidden' });
  await search.and(demo.locator(':focus')).waitFor();
  await demo.getByRole('button', { name: 'Cart, 2 items', exact: true }).click();
  await demo.getByRole('button', { name: 'Remove Organic Apples' }).click();
  await demo.getByRole('button', { name: 'Close cart' }).click();
  await marketNavigation.getByRole('link', { name: 'Shop all', exact: true }).click();
  await demo.getByRole('button', { name: 'Add Greek Yogurt to cart', exact: true }).waitFor();

  await demo.getByRole('button', { name: 'Manager', exact: true }).click();
  await demo.getByRole('heading', { name: 'Stock position' }).waitFor();
  await demo.getByRole('button', { name: 'Purchasing', exact: true }).click();
  await demo.getByRole('button', { name: /North Market Produce/ }).click();
  await demo.getByLabel('Delivery reference').fill('DEMO-123');
  await demo.getByLabel('Units received').fill('2');
  await demo.getByLabel('Lot reference').fill('APL-DEMO');
  await demo.getByRole('button', { name: 'Record delivery' }).click();
  await demo.getByText('Delivery DEMO-123 recorded.', { exact: true }).waitFor();
  await demo.getByText(/DEMO-123 ·/).click();
  await demo.getByText(/APL-DEMO · 2 units/).waitFor();

  await demo.getByRole('button', { name: 'Inventory', exact: true }).click();
  const milkRow = demo.getByRole('row').filter({ hasText: 'Oat Milk' });
  await milkRow.getByText('Drinks', { exact: true }).click();
  await milkRow.getByLabel('Department for Oat Milk').fill('Pantry');
  await milkRow.getByRole('button', { name: 'Save department' }).click();
  await demo.getByText('Department updated.', { exact: true }).waitFor();
  await demo.getByRole('button', { name: 'Cashier', exact: true }).click();
  assert.equal(await demo.getByRole('button', { name: 'Purchasing', exact: true }).count(), 0);
  const departments = demo.getByRole('group', { name: 'Product departments' });
  await departments.getByRole('button', { name: 'Pantry', exact: true }).click();
  await demo.getByRole('button', { name: 'Add Oat Milk to cart' }).waitFor();
  await departments.getByRole('button', { name: 'Bakery', exact: true }).click();
  const breadPhoto = demo.locator('.grocery-store-photo--bread').first();
  assert.ok(await breadPhoto.evaluate(async (photo) => {
    const image = new Image();
    image.src = getComputedStyle(photo).backgroundImage.slice(5, -2);
    await image.decode();
    return image.naturalWidth > 0 && new URL(image.src).origin === location.origin;
  }));
  await demo.getByRole('button', { name: 'Add Wholegrain Bread to cart' }).click();
  const cartButton = demo.getByRole('button', { name: /^Cart\b/i });
  const cart = demo.getByRole('dialog', { name: 'Cart', exact: true });
  const breadQuantity = cart.getByRole('spinbutton', { name: 'Quantity of Wholegrain Bread', exact: true });
  const increaseBread = cart.getByRole('button', { name: 'Increase quantity of Wholegrain Bread', exact: true });
  await cartButton.click();
  await increaseBread.click();
  assert.equal(await breadQuantity.inputValue(), '2');
  assert.equal(await increaseBread.isEnabled(), false);
  await page.keyboard.press('Escape');
  await cart.waitFor({ state: 'hidden' });
  assert.equal(await cartButton.evaluate((button) => button === document.activeElement), true);
  await cartButton.click();
  assert.equal(await breadQuantity.inputValue(), '2');
  await cart.getByRole('button', { name: 'Decrease quantity of Wholegrain Bread' }).click();
  assert.equal(await breadQuantity.inputValue(), '1');
  assert.ok(await increaseBread.isEnabled());
  await increaseBread.click();
  await cart.getByLabel('Scan or enter barcode').fill('012345670012');
  await cart.getByRole('button', { name: 'Add scanned item' }).click();
  await cart.getByRole('button', { name: 'Complete sale' }).click();
  const receipt = cart.locator('section').filter({ has: demo.getByRole('heading', { name: 'Last receipt' }) });
  const receiptId = await receipt.locator('code').innerText();
  await cart.getByRole('button', { name: 'Close cart' }).click();
  const inStockOnly = demo.getByLabel('In stock only');
  await inStockOnly.check();
  await demo.getByRole('button', { name: 'View Wholegrain Bread', exact: true }).waitFor({ state: 'hidden' });
  await inStockOnly.uncheck();
  assert.equal(await demo.getByRole('button', { name: 'Add Wholegrain Bread to cart' }).isEnabled(), false);
  await demo.getByRole('button', { name: 'Receipts', exact: true }).click();
  const journal = demo.getByRole('row').filter({ hasText: receiptId.slice(0, 8) });
  await journal.getByText('Lot allocations', { exact: true }).click();
  await journal.getByText(/YOG-B42 · 1/).waitFor();
  await demo.getByRole('button', { name: 'Reset sample data' }).click();
  await storefront.waitFor();
  await cartButton.click();
  await cart.waitFor();
  assert.equal(await cart.getByRole('heading', { name: 'Last receipt' }).count(), 0);
  await cart.getByRole('button', { name: 'Close cart' }).click();
  assert.ok(await demo.locator('html').evaluate((node) => node.scrollWidth <= innerWidth));
  await demo.getByRole('link', { name: /Starter Kits catalog/ }).click();
  assert.equal(await brief.inputValue(), 'An unsaved grocery brief.');
  assert.match(await page.locator('html').evaluate((root) => getComputedStyle(root).fontFamily), /Geist/);
  assert.deepEqual(requests, []);
});

test('Retail and Employee live demos share sample work across roles', { timeout: 45_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const catalog = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await catalog.goto(new URL('catalog/', origin).href);
  const requests = [];
  catalog.context().on('request', (request) => {
    if (request.resourceType() === 'fetch' || request.resourceType() === 'xhr') requests.push(request.url());
  });

  async function openDemo(name) {
    if (!new URL(catalog.url()).pathname.endsWith('/catalog/')) await catalog.getByRole('link', { name: /Starter Kits catalog/ }).click();
    await catalog.getByRole('region', { name: 'Browse starters' }).getByRole('button', { name: new RegExp(name) }).click();
    await catalog.getByRole('link', { name: `Try the ${name} demo`, exact: true }).click();
    assert.equal(catalog.context().pages().length, 1);
    assert.equal(catalog.frames().length, 1);
    assert.equal(await catalog.getByRole('navigation', { name: 'Main navigation' }).isVisible(), false);
    return catalog;
  }

  const retail = await openDemo('Retail E-commerce');
  await retail.getByRole('heading', { name: 'Made for the everyday.' }).waitFor();
  await retail.locator('.retail-editorial').evaluate((photo) => photo.decode());
  await retail.getByRole('button', { name: 'Shop apparel' }).click();
  await retail.getByRole('heading', { name: 'Apparel', exact: true }).waitFor();
  assert.equal(await retail.getByRole('button', { name: 'View Canvas Market Tote' }).count(), 0);
  await retail.getByRole('navigation', { name: 'Shop navigation' }).getByRole('button', { name: 'Collection' }).click();
  await retail.getByLabel('Search products').fill('CAN-TOTE');
  await retail.getByRole('button', { name: 'Save Canvas Market Tote' }).click();
  await retail.getByRole('button', { name: 'Saved 1', exact: true }).click();
  await retail.getByRole('heading', { name: 'Saved products', exact: true }).waitFor();
  const tote = retail.getByRole('button', { name: 'View Canvas Market Tote' });
  await tote.press('Enter');
  const product = retail.getByRole('dialog', { name: 'Canvas Market Tote' });
  await product.getByText('CAN-TOTE · 24 available').waitFor();
  await product.getByRole('button', { name: 'Increase quantity to add' }).click();
  await product.getByRole('button', { name: 'Add to bag · $57.00' }).click();
  await product.getByText('2 in your bag', { exact: true }).waitFor();
  await catalog.keyboard.press('Escape');
  await tote.and(retail.locator(':focus')).waitFor();
  await retail.getByRole('button', { name: 'Shopping bag, 2 items', exact: true }).click();
  const shoppingBag = retail.getByRole('dialog', { name: 'Shopping bag', exact: true });
  assert.equal(await shoppingBag.getByRole('spinbutton', { name: 'Quantity of Canvas Market Tote' }).inputValue(), '2');
  const address = 'Demo pickup desk';
  await shoppingBag.getByLabel('Delivery details').fill(address);
  await shoppingBag.getByRole('button', { name: 'Place order' }).click();
  await shoppingBag.waitFor({ state: 'hidden' });
  await retail.getByRole('heading', { name: 'Your orders' }).waitFor();
  const retailOrder = retail.locator('article').filter({ hasText: address });
  await retailOrder.getByText('placed', { exact: true }).waitFor();
  assert.equal(await retail.getByText('Juniper Studio, 14 Sample Lane', { exact: true }).count(), 0);
  await retail.getByRole('button', { name: 'Merchant', exact: true }).click();
  await retailOrder.getByRole('button', { name: 'Mark packed' }).click();
  await retailOrder.getByLabel('Tracking reference').fill('DEMO-SHIP-47');
  await retailOrder.getByRole('button', { name: 'Mark shipped' }).click();
  await retailOrder.getByText('Tracking DEMO-SHIP-47', { exact: true }).waitFor();
  await retail.getByRole('button', { name: 'Shopper', exact: true }).click();
  await retail.getByRole('button', { name: 'My orders', exact: true }).click();
  await retailOrder.getByText('shipped', { exact: true }).waitFor();
  await retail.getByRole('button', { name: 'Reset sample data' }).click();
  await retail.getByRole('button', { name: 'My orders', exact: true }).click();
  await retail.getByText('No orders yet.', { exact: true }).waitFor();
  assert.ok(await retail.locator('html').evaluate((node) => node.scrollWidth <= innerWidth));

  const people = await openDemo('Employee Management System');
  await people.getByRole('heading', { name: 'People overview' }).waitFor();
  await people.getByRole('button', { name: 'Open attendance' }).click();
  await people.getByRole('button', { name: 'Check in', exact: true }).click();
  await people.getByRole('button', { name: 'Check out', exact: true }).waitFor();
  await people.getByRole('button', { name: 'Manager', exact: true }).click();
  await people.getByRole('button', { name: 'Attendance', exact: true }).click();
  await people.getByRole('row', { name: /Maya Chen.*Open/ }).waitFor();
  assert.equal(await people.getByRole('row', { name: /Noah Martin/ }).count(), 0);
  await people.getByRole('button', { name: 'Employee', exact: true }).click();
  await people.getByRole('button', { name: 'Attendance', exact: true }).click();
  await people.getByRole('button', { name: 'Check out', exact: true }).click();
  await people.getByText('Shift complete', { exact: true }).waitFor();
  await people.getByRole('button', { name: 'Leave desk', exact: true }).click();
  await people.getByRole('heading', { name: 'Your leave requests' }).waitFor();
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + 28);
  while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);
  await people.getByLabel('First day').fill(date);
  await people.getByLabel('Last day').fill(date);
  await people.getByRole('button', { name: 'Submit leave request' }).click();
  const leave = people.locator('article').filter({ hasText: `${date} to ${date}` });
  await leave.getByText('pending', { exact: true }).waitFor();

  await people.getByRole('button', { name: 'Manager', exact: true }).click();
  await people.getByRole('button', { name: 'Leave desk', exact: true }).click();
  await people.getByRole('heading', { name: 'Leave inbox' }).waitFor();
  assert.equal(await people.getByRole('heading', { name: 'Noah Martin', exact: true }).count(), 0);
  await leave.getByLabel('Decision note').fill('Coverage confirmed for the demo.');
  await leave.getByRole('button', { name: 'Record decision' }).click();
  await leave.getByText('approved', { exact: true }).waitFor();
  await people.getByRole('button', { name: 'HR', exact: true }).click();
  await people.getByRole('button', { name: 'Directory', exact: true }).click();
  await people.getByRole('heading', { name: 'Employee directory' }).waitFor();
  await people.getByLabel('Filter by department').selectOption('Operations');
  assert.equal(await people.getByRole('row', { name: /Noah Martin/ }).count(), 0);
  await people.getByRole('searchbox', { name: 'Find employees and teams' }).fill('logistics');
  const mayaProfile = people.getByRole('button', { name: "View Maya Chen's profile" });
  await mayaProfile.click();
  await people.getByRole('dialog', { name: 'Maya Chen' }).getByText('Ava Kapoor', { exact: true }).waitFor();
  await catalog.keyboard.press('Escape');
  assert.equal(await mayaProfile.evaluate((element) => element === document.activeElement), true);
  await people.getByRole('button', { name: 'Leave journal', exact: true }).click();
  await people.getByRole('row', { name: /Maya Chen.*-1.*Approved leave/ }).waitFor();
  await people.getByRole('button', { name: 'Employee', exact: true }).click();
  await people.getByRole('button', { name: 'Leave desk', exact: true }).click();
  await leave.getByText('Coverage confirmed for the demo.', { exact: true }).waitFor();
  await people.getByRole('button', { name: 'Reset sample data' }).click();
  await people.getByRole('button', { name: 'Attendance', exact: true }).click();
  await people.getByRole('button', { name: 'Check in', exact: true }).waitFor();
  await people.getByRole('button', { name: 'Leave desk', exact: true }).click();
  await people.getByRole('heading', { name: 'Your leave requests' }).waitFor();
  assert.equal(await leave.count(), 0);
  assert.ok(await people.locator('html').evaluate((node) => node.scrollWidth <= innerWidth));
  assert.deepEqual(requests, []);
});

test('Relayroom live demo exchanges messages and replies across linked tabs', { timeout: 45_000 }, async (t) => {
  const origin = await previewOrigin(t, '/ai-starter-kits/');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const catalog = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const network = [];
  catalog.context().on('request', (request) => {
    if (['fetch', 'xhr', 'eventsource'].includes(request.resourceType())) network.push(request.url());
  });
  await catalog.goto(new URL('catalog/', origin).href);
  await catalog.getByRole('region', { name: 'Browse starters' }).getByRole('button', { name: /Real-time Team Chat/ }).click();
  await catalog.getByRole('link', { name: 'Try the Real-time Team Chat demo' }).click();
  await catalog.waitForURL((url) => url.pathname === new URL('demo/', origin).pathname && url.searchParams.get('starter') === 'chat');
  assert.equal(catalog.context().pages().length, 1);
  assert.equal(catalog.frames().length, 1);
  assert.equal(await catalog.getByRole('navigation', { name: 'Main navigation' }).isVisible(), false);
  const maya = catalog;
  const [noah] = await Promise.all([
    catalog.waitForEvent('popup'), maya.getByRole('link', { name: 'Open teammate view (new tab)' }).click(),
  ]);
  for (const tab of [maya, noah]) {
    const conversationList = tab.getByRole('button', { name: 'Design studio', exact: true });
    const messageBox = tab.getByRole('textbox', { name: 'Message', exact: true });
    await Promise.race([conversationList.waitFor(), messageBox.waitFor()]);
    if (await conversationList.isVisible()) await conversationList.click();
    await tab.getByRole('heading', { name: 'Design studio', exact: true }).waitFor();
  }
  const history = (tab) => tab.getByRole('log', { name: 'Messages', exact: true });
  const composer = (tab) => tab.getByRole('textbox', { name: 'Message', exact: true });
  const send = (tab) => tab.getByRole('button', { name: 'Send message', exact: true }).click();
  await composer(maya).fill('Ready for our team demo?');
  await noah.getByText('Maya Chen is typing…', { exact: true }).waitFor({ timeout: 5_000 });
  await send(maya);
  const incoming = history(noah).getByText('Ready for our team demo?', { exact: true });
  await incoming.waitFor();
  await incoming.locator('xpath=ancestor::li').getByRole('button', { name: 'Reply', exact: true }).click();
  await composer(noah).fill('Ready from this tab.');
  await send(noah);
  const reply = history(maya).getByText('Ready from this tab.', { exact: true });
  await reply.waitFor();
  assert.ok(await reply.locator('xpath=ancestor::li').getByRole('blockquote').getByText('Ready for our team demo?').isVisible());
  await maya.getByRole('button', { name: 'Back to conversations' }).click();
  await maya.getByRole('searchbox', { name: 'Search conversations' }).fill('design');
  assert.equal(await maya.getByRole('button', { name: 'Watercooler', exact: true }).count(), 0);
  assert.ok(await maya.locator('html').evaluate((node) => node.scrollWidth <= innerWidth));
  assert.deepEqual(network, []);
});


test('local-only selection and keyboard repair flow stay private on mobile',async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  await page.goto(new URL('catalog/',origin).href);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Filter by deployment').selectOption('No Docker required');
  await page.getByLabel('Search starters').fill('hackathon team');
  await page.getByRole('button',{name:'Hackathon Team Manager',exact:true}).click();
  const setup = page.getByRole('region', { name: 'Run your project' });
  await setup.getByRole('heading', { name: 'Requirements' }).waitFor();
  assert.match(await setup.innerText(), /Node.js .* with npm .* No Docker required/);
  assert.equal(await setup.locator('a[href*="github.com"], select').count(), 0);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async text => { window.setupCommands = text; }
  }}));
  await setup.getByRole('button', { name: 'Copy setup commands' }).click();
  assert.equal(await page.evaluate(() => window.setupCommands), 'npm ci\nnpm run build\nnpm start');
  await page.getByText('Troubleshoot startup',{exact:true}).press('Enter');
  const writes=[];
  page.on('request',req=>{if(req.method()!=='GET') writes.push(req.url());});
  const input=page.getByLabel('Diagnostic JSON for hackathon-team-local');
  const report={configuration:'hackathon-team-local',mode:'local',version:1,failures:['port']};
  await input.fill(JSON.stringify({...report,extra:'ignored'}));
  await page.getByRole('button',{name:'Review checks'}).click();
  await page.getByText(/Use only the JSON line/).waitFor();
  await input.fill(JSON.stringify(report));
  await page.getByRole('button',{name:'Review checks'}).click();
  await page.getByRole('button',{name:'Copy repair prompt'}).waitFor();
  await page.getByLabel('Repair budget').selectOption('4000');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  assert.deepEqual(writes,[]);
});

test('worker analysis recommends context, compares snapshots and stores decisions locally',async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(10000);
  await page.goto(origin);
  await openProjectTools(page);
  const zip=value=>({name:'local.zip',mimeType:'application/zip',buffer:Buffer.from(archiveProject(new Map([
    ['service.ts',"import './model'; export const service="+value],['model.ts','export const value=1;']
  ])))});
  await page.getByLabel('Project ZIP').setInputFiles(zip(1));
  await page.getByText("Advanced handoff tools",{exact:true}).click();
  await page.getByLabel('Remaining task',{exact:true}).fill('Change service output');
  await page.getByRole('button',{name:'Analyze project'}).click();
  await page.getByRole('button',{name:'Use suggested excerpts'}).click();
  await page.getByText('Review service.ts',{exact:true}).waitFor();
  await page.getByLabel('Compare with second ZIP').setInputFiles(zip(2));
  await page.getByText(/modified service.ts/).waitFor();
  await page.getByText('Resume checkpoint',{exact:true}).click();
  await page.getByLabel(/Implementation decisions/).fill('Preserve the API');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByText('Download resume checkpoint',{exact:true}).click()]);
  assert.equal(JSON.parse(await readFile(await download.path(),'utf8')).schemaVersion,3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});


test('AI Tools demos import real PDF text, cite pages and capture a dated task without uploading data', {timeout:70000}, async t=>{
  const origin=await previewOrigin(t,'/ai-starter-kits/');
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1340,height:950}});
  page.setDefaultTimeout(10000);
  await page.setContent('<article style="break-after:page">Built web applications with HTML and CSS for 14 customers.</article><article>Travel reimbursement is 625 euros per researcher.</article>');
  const file={name:'field-guide.pdf',mimeType:'application/pdf',buffer:await page.pdf()};
  const posts=[];
  page.on('request',req=>{if(req.method()==='POST') posts.push(req.url());});
  const button=name=>page.getByRole('button',{name,exact:true});
  for(const [id,name] of [['resume-analyzer','AI Resume Analyzer'],['pdf-chat','Chat with PDF (RAG)'],['personal-assistant','Personal Assistant']]){
    await page.goto(new URL('catalog/?genre=AI+Tools',origin).href);
    await button(name).click();
    await page.getByRole('link',{name:'Try the '+name+' demo'}).click();
    await page.locator('.studio h1').waitFor();
    const directory=process.env.STARTER_PREVIEW_DIR;
    if(directory){
      await mkdir(directory,{recursive:true});
      await page.screenshot({path:join(directory,id+'.png'),animations:'disabled'});
    }
    for(const width of [390,320,768,1340]){
      await page.setViewportSize({width,height:950});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+' overflow at '+width);
    }
    if(id==='resume-analyzer'){
      await page.locator('.studio input[type=file]').setInputFiles(file);
      await page.locator('.empty').waitFor();
      assert.match(await page.getByLabel('Resume text').inputValue(),/14 customers/);
      await page.getByLabel('Job description').fill('CSS and HTML');
      await button('Analyze resume →').click();
      await page.getByText('2 / 2',{exact:true}).waitFor();
      await button('Save review').click();
      await button('Saved reviews (1)').click();
      await page.locator('.saved button').first().click();
    }else if(id==='pdf-chat'){
      await page.locator('.studio input[type=file]').setInputFiles(file);
      await page.locator('.tools strong').filter({hasText:'field-guide.pdf'}).waitFor();
      await page.getByLabel('Question',{exact:true}).fill('What is the reimbursement?');
      await button('Send question').click();
      await button('Page 2 ↗').click();
      assert.match(await page.locator('mark').innerText(),/625 euros/);
      await button('Save to library').click();
      await page.getByLabel('Open a document').selectOption('0');
      await page.getByLabel('Open a document').selectOption('1');
      assert.match(await page.locator('.thread').innerText(),/625 euros/);
    }else{
      await page.getByLabel('Quick capture').fill('Call Sam tomorrow at 3pm !');
      await button('Review ↗').click();
      assert.equal(await page.getByLabel('Time',{exact:true}).inputValue(),'15:00');
      await button('Save item').click();
      await button('Ask Daylight').click();
      await button('Priorities this week').click();
      await page.locator('.responses').getByText(/Call Sam/).waitFor();
      await page.getByLabel('Complete Call Sam').check();
      await button('Open').click();
      assert.equal(await page.getByLabel('Complete Call Sam').count(),0);
    }
    await page.getByRole('link',{name:/Use this starter/}).click();
    assert.equal(new URL(page.url()).searchParams.get('configuration'),id+'-local');
    const [zip] = await Promise.all([
      page.waitForEvent('download'), button('Download project ZIP').click(),
    ]);
    const files = unzipSync(await readFile(await zip.path()));
    assert.equal(JSON.parse(strFromU8(files['project.json'])).configuration, id + '-local');
    assert.match(strFromU8(files['README.md']), /OLLAMA_MODEL/);
    assert.ok(files[id + '/App.tsx'] && files[id + '/server.mjs'] && files['ai-workspace/records.sql']);
    assert.equal(Boolean(files['ai-workspace/pdf.ts']), id !== 'personal-assistant');
  }
  assert.deepEqual(posts,[]);
});

test('Project Architect exports a reviewed plan and reopens it privately on mobile', {timeout:50000}, async t=>{
  const origin=await previewOrigin(t,'/ai-starter-kits/');
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.url());});
  page.setDefaultTimeout(8500);
  await page.goto(origin+'plan/');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await click('Try a study planner example');
  await fits();
  await click('Review requirements');
  await click('Find starters');
  await page.getByRole('button',{name:/Study Planner.*Schedule study sessions/i}).click();
  await page.getByText('study-planner-local-calendar-reporting',{exact:true}).waitFor();
  await fits();
  await click('Customize project');
  await page.getByLabel('Project name',{exact:true}).fill('Study Club');
  await page.getByLabel('Agent instructions').selectOption('Claude');
  await click('Prepare export');
  const launch=await page.getByLabel('First prompt for your AI agent').inputValue();
  assert.match(launch,/PROJECT.md and CLAUDE.md/);assert.match(launch,/prompts\/task-1.md/);
  await click('Database');
  await click('Requests');
  await fits();
  await page.getByRole('checkbox',{name:/I reviewed the scope/}).check();
  const pending=page.waitForEvent('download');
  await click('Download planned project');
  const buffer=await readFile(await (await pending).path());
  const files=unzipSync(buffer);
  assert.ok(files['CLAUDE.md']&&!files['AGENTS.md']);
  assert.match(strFromU8(files['PROJECT.md']),/Study Club/);
  assert.match(strFromU8(files['prompts/task-1.md']),/PROJECT_MEMORY.md/);
  assert.ok(files['features/calendar.mjs']&&files['features/reporting.mjs']&&!files['features/activity.mjs']);
  assert.match(strFromU8(files['prompts/task-1.md']),/printable weekly view/);
  assert.ok(!files['prompts/task-2.md']);
  await page.goto(origin+'open/');
  await page.getByLabel('Project ZIP').setInputFiles({name:'project.zip',mimeType:'application/zip',buffer});
  await click('Reopen blueprint');
  await page.getByRole('heading',{name:'Review the brief'}).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
});

test('catalog categories share one responsive grid and uniform preview frames', { timeout: 25_000 }, async t => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 3600 }, reducedMotion: 'reduce' });
  await page.goto(origin + 'catalog/');
  const grids = page.locator('.catalog-gallery-grid');
  await grids.first().waitFor();
  assert.ok(await grids.count() > 1);
  const cards = grids.locator('.catalog-entry');
  assert.equal(await cards.locator('.catalog-save, details, .catalog-gallery-meta, .catalog-gallery-description').count(),0);
  const standalone = grids.locator('.standalone-card');
  assert.equal(await cards.count(), 16);
  assert.ok(await standalone.count() > 0);
  assert.equal(await cards.getByRole('button').count() + await standalone.count(), await cards.count());
  assert.equal(await grids.getByRole('link').count(),await cards.count());
  assert.equal(await cards.getByText(/^Details\s*↗/).count(), 0);
  assert.equal(await grids.locator('a.catalog-gallery-title, a.standalone-card .catalog-gallery-title').count(), await cards.count());
  const ratings = cards.locator('.catalog-gallery-media .thumbnail-rating');
  assert.equal(await ratings.count() + await standalone.locator('.thumbnail-language').count(),await cards.count());
  for (const rating of await ratings.all()) {
    const label = await rating.getAttribute('title');
    if (!label) {
      assert.equal(await rating.innerText(),'Awaiting evaluation');
      continue;
    }
    const total = Number(label.match(/([\d.]+)\/100/)[1]);
    assert.equal(await rating.locator('span[aria-hidden]').innerText(),(Math.round(total/2)/10).toFixed(1));
  }
  await grids.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));

  for (const [width, columns] of [[1440, 4], [1024, 3], [768, 2], [552, 2], [390, 1], [320, 1]]) {
    await page.setViewportSize({ width, height: 850 });
    const counts = await grids.evaluateAll(nodes => nodes.map(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length));
    assert.ok(counts.every(count => count === columns), 'Inconsistent column counts at ' + width);
    assert.ok(await cards.evaluateAll(entries => entries.every(entry => {
      const badge = entry.querySelector('.thumbnail-rating, .thumbnail-language').getBoundingClientRect();
      const frame = entry.querySelector('.catalog-gallery-frame').getBoundingClientRect();
      const tile = entry.querySelector('.catalog-gallery-media').getBoundingClientRect();
      return badge.top >= frame.bottom && badge.left >= tile.left && badge.right <= tile.right && badge.bottom <= tile.bottom;
    })), 'Ratings should fit below the screenshot at ' + width);
    for (const selector of ['.catalog-gallery-media', '.catalog-gallery-frame']) {
      const sizes = await grids.locator(selector).evaluateAll(nodes => nodes.map(node => {
        const { width, height } = node.getBoundingClientRect();
        return { width, height };
      }));
      const first = sizes[0];
      assert.ok(first.width > 0 && first.height > 0);
      assert.ok(sizes.every(size => Math.abs(size.width - first.width) < 1 && Math.abs(size.height - first.height) < 1),
        selector + ' changed size between categories at ' + width);
    }
  }
});

test('catalog search works with collapsed filters and keeps selections until cleared', { timeout: 25_000 }, async t => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(7500);
  await page.goto(origin + 'catalog/');
  const catalog = page.getByRole('region', { name: 'Browse starters' });
  const toggle = catalog.getByRole('button', { name: /^Filters\b/ });
  const search = catalog.getByRole('searchbox');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await catalog.getByRole('combobox').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press('/');
  assert.ok(await search.evaluate(el => el === document.activeElement));
  const searchTop = await search.evaluate(el => el.getBoundingClientRect().top);
  await search.fill('grocery');
  await catalog.getByRole('button', { name: /Grocery Management System/ }).waitFor();
  assert.equal(await search.evaluate(el => el.getBoundingClientRect().top), searchTop);
  await search.press('Escape');
  assert.equal(await search.inputValue(), '');

  await toggle.press('Enter');
  const panel = catalog.getByRole('group', { name: 'Starter filters' });
  assert.equal(await panel.getByRole('combobox').count(), 8);
  const level = panel.getByLabel('Setup difficulty');
  await level.selectOption('Beginner');
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await catalog.evaluate(el => el.scrollWidth <= el.clientWidth), 'Overflow at ' + width);
  }
  await level.press('Escape');
  assert.ok(await toggle.evaluate(el => el === document.activeElement));
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.ok(await panel.isHidden());
  await catalog.getByRole('button', { name: 'Filters 1 active' }).click();
  assert.equal(await level.inputValue(), 'Beginner');
  await toggle.click();
  await catalog.getByRole('button', { name: 'Clear filters' }).click();
  await catalog.getByRole('button', { name: 'Filters', exact: true }).click();
  assert.equal(await level.inputValue(), '');
});

test('one compatible preset follows catalog filters into details, comparison and setup', {timeout: 35000}, async t=>{
  const origin=await previewOrigin(t,'/ai-starter-kits/');
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  page.setDefaultTimeout(7500);
  await page.goto(origin+'catalog/');
  const catalog=page.getByRole('region',{name:'Browse starters'});
  await catalog.getByRole('button',{name:'Filters',exact:true}).click();
  const ability=catalog.getByLabel('Capability or collection');
  const deployment=catalog.getByLabel('Filter by deployment');
  await ability.selectOption('deadlines');
  assert.equal(await catalog.locator('.catalog-entry').count(),2);
  await catalog.getByRole('searchbox').fill('Task Tracker');
  await ability.selectOption('kanban');
  await deployment.selectOption('Docker Compose');
  await catalog.getByText(/No starters match this search/).waitFor();
  await deployment.selectOption('No Docker required');
  await ability.selectOption('accounts');
  const tracker=catalog.locator('.catalog-entry').filter({hasText:'Task Tracker'});
  const link=tracker.getByRole('link',{name:'Details for Task Tracker'});
  const href=await link.getAttribute('href');
  await link.click();
  await page.getByRole('button',{name:'Compare',exact:true}).click();
  await page.getByRole('link',{name:'View comparison (1/3)'}).click();
  const details=await browser.newPage();
  details.setDefaultTimeout(7000);
  await details.goto(href);
  assert.equal(await details.getByRole('combobox',{name:'Configuration',exact:true}).inputValue(),'tracker-local-auth');
  await details.goto(origin+'starter/?id=tracker&preset=inventory-local-auth');
  assert.equal(await details.getByRole('combobox',{name:'Configuration',exact:true}).inputValue(),'tracker-local');
  await details.goto(origin+'starter/?id=inventory');
  const configurations = details.getByRole('combobox',{name:'Configuration',exact:true});
  await configurations.getByRole('option',{name:/Local Node.js/}).waitFor({state:'attached'});
  await configurations.selectOption('inventory-docker-auth');
  assert.match(await details.getByRole('link',{name:'Configure starter'}).getAttribute('href'),/configuration=inventory-docker-auth/);
  assert.equal(new URL(details.url()).searchParams.get('preset'),'inventory-docker-auth');
  await details.close();
  await deployment.selectOption('Docker Compose');
  await tracker.getByRole('button',{name:'Task Tracker',exact:true}).click();
  await page.waitForURL(/configuration=tracker-docker-auth/);
  await page.goBack();
  await catalog.getByRole('button',{name:'Open Task Tracker'}).click();
  await page.waitForURL(/configuration=tracker-local-auth/);
});

test('catalog favorites persist by choice and comparison stays limited to three',async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage();page.setDefaultTimeout(7000);
  await page.goto(origin+'catalog/');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Capability or collection').selectOption('calendar');
  const links=page.locator('.catalog-entry > a.catalog-gallery-title');
  assert.equal(await links.count(),2);
  const choose = async (index,save=false) => {
    await links.nth(index).click();
    if (save) await page.getByRole('button',{name:'Favorite',exact:true}).click();
    await page.getByRole('button',{name:'Compare',exact:true}).click();
    await page.getByRole('link',{name:'All starters',exact:true}).click();
  };
  await choose(0,true);
  await choose(1);
  await page.getByLabel('Capability or collection').selectOption('');
  const names=await page.locator('.catalog-comparison strong').allInnerTexts();
  const other=(await page.locator('.catalog-gallery-title').allInnerTexts())
    .map((name,i) => names.includes(name)?-1:i).filter(i => i>=0);
  await choose(other[0]);
  assert.equal(await page.locator('.catalog-comparison article').count(),3);
  await links.nth(other[1]).click();
  assert.ok(await page.getByRole('button',{name:'Compare',exact:true}).isDisabled());
  await page.getByRole('link',{name:'All starters',exact:true}).click();
  await page.reload();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Capability or collection').selectOption('favorites');
  assert.equal(await page.locator('.catalog-gallery-card').count(),1);
});

for(const [term,title] of [['placement drives','Campus Placement Portal'],['freelance projects','Freelance Client Workspace'],['warehouse management','Warehouse Management System'],['hackathon submission','Hackathon Submission Hub'],['learning roadmap','Personal Learning Roadmap']]){
 test('interactive catalog sample for '+title,{timeout:35000},async t=>{
   const origin=await previewOrigin(t);
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage({viewport:{width:390,height:820}});
   page.setDefaultTimeout(8000);
   await page.goto(origin+'catalog/');
   await page.locator('.catalog-gallery-search input').waitFor();
   await page.keyboard.press('/');
   await page.keyboard.type(term);
   const item=page.locator('.catalog-entry').filter({hasText:title}).first();
   await item.getByRole('link',{name:'Details for '+title}).click();
   await page.locator('.kit-detail summary').click();
   const sample=page.locator('.kit-detail section');
   await sample.locator('input').fill('7');
   if(term==='hackathon submission'){
     assert.ok(await sample.locator('button').isDisabled());
     await sample.locator('input').fill('3');
   }
   await sample.locator('button').click();
   assert.equal(await sample.locator('li').count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 });
}
for(const [term,expected] of [['kanban','Hackathon Team'],['comments','Recruitment Pipeline'],['filters','Coding Practice Journal']]){
 test('capability filter '+term,{timeout:25000},async t=>{
   const origin=await previewOrigin(t);
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage();page.setDefaultTimeout(7500);
   await page.goto(origin+'catalog/');
   await page.getByRole('button', { name: 'Filters', exact: true }).click();
   await page.getByLabel('Capability or collection').selectOption(term);
   assert.equal(await page.locator('.catalog-entry').count(),2);
   await page.locator('.catalog-entry').filter({hasText:expected}).getByRole('button').click();
   assert.ok(new URL(page.url()).searchParams.get('configuration').includes(term));
 });
}
for(const scenario of ['requirements','theme','team','budget','memory']){
 test('Studio browser workflow '+scenario,{timeout:35000},async t=>{
   const origin=await previewOrigin(t);
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage();page.setDefaultTimeout(9000);
   await page.goto(origin+'plan/');
   const click=name=>page.getByRole('button',{name,exact:true}).click();
   await click('Try a study planner example');await click('Review requirements');
   if(scenario==='requirements'){
     await page.getByText('Detected project scope').waitFor();
     await click('Add requirement');
     await click('Find starters');
     await page.getByRole('alert').filter({hasText:'empty rows'}).waitFor();return;
   }
   await click('Find starters');
   await page.getByRole('button',{name:/Study Planner.*Schedule study sessions/i}).click();
   await page.getByLabel(/Contributor and responsibility/).first().fill('Sam');
   await click('Customize project');
   if(scenario==='theme'){
     const font=page.getByLabel('Typeface');
     await font.selectOption('Georgia');await click('Undo');assert.equal(await font.inputValue(),'system-ui');
     await click('Redo');assert.equal(await font.inputValue(),'Georgia');return;
   }
   await click('Prepare export');
   if(scenario==='budget'){
     const field=page.getByLabel('Target input budget');
     await field.selectOption('1000');
     await page.locator('meter').waitFor();assert.equal(await field.inputValue(),'1000');return;
   }
   if(scenario==='team'){
     await page.locator('summary').filter({hasText:'Sam'}).click();
     await page.getByLabel('Supporting evidence').fill('Printed');
     await page.getByLabel('Check outcome').selectOption('passed');
     const pending=page.waitForEvent('download');
     await click('Export progress');
     const path=await (await pending).path();
     await page.getByLabel('Import progress report').setInputFiles(path);
     await click('Accept incoming results');return;
   }
   await page.getByText('Files changed from the preset').click();
   await page.getByText('PROJECT_MEMORY.md',{exact:true}).waitFor();
 });
}

for(const id of ['practice','construction','roadmap','warehouse','recruitment','study-planner','placement','restaurant','freelance','submission','hackathon-team','grant-tracker']){
 test('shareable starter workflow and configuration under a prefix '+id,{timeout:30000},async t=>{
   const origin=await previewOrigin(t,'/ai-starter-kits/');
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage({viewport:{width:390,height:844}});
   page.setDefaultTimeout(5000);
   await page.goto(origin+'starter/?id='+id);
   const technical = page.locator('.starter-technical');
   await technical.locator('summary').click();
   await technical.getByText(/static API routes/).waitFor();
   assert.equal(await page.locator('#starter-heading').count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.getByRole('link',{name:'Configure starter',exact:true}).click();
   await page.waitForURL(/build\/\?configuration=/);
   await page.goBack();
   await page.locator('#starter-heading').waitFor();
   assert.equal(await technical.getAttribute('open'),null);
 });
}

for(const id of ['tracker','help-desk','appointments','grant-tracker','csv-review','reading-library','dataset-labeling','experiment-tracker']){
 test('keyboard access to project setup '+id,{timeout:30000},async t=>{
   const origin=await previewOrigin(t);
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage({viewport:{width:1280,height:850}});
   page.setDefaultTimeout(12000);
   await page.goto(origin+'starter/?id='+id);
   await page.locator('#starter-heading').waitFor();
   assert.equal(await page.getByText('Get running',{exact:true}).count(),0);
   await page.getByRole('link',{name:'Configure starter',exact:true}).press('Enter');
   await page.getByRole('button',{name:'Download project ZIP',exact:true}).waitFor();
 });
}

test('session collector keeps simulation results local and downloads aggregate evidence',async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.goto(origin+'trials/');
 page.setDefaultTimeout(6000);
 const writes=[];
 page.on('request',r=>{if(r.method()!=='GET')writes.push(r.method());});
 await page.getByText('Optional workflow feedback').click();
 await page.getByLabel('Respond to a review').selectOption('Needed help');
 const [feedback]=await Promise.all([page.waitForEvent('download'),page.getByText('Download workflow feedback').click()]);
 assert.deepEqual(JSON.parse(await readFile(await feedback.path(),'utf8')),{version:1,rows:[{step:'Respond to a review',outcome:'Needed help'}]});
 await page.getByText('Clear answers').click();
 assert.ok(await page.getByText('Download workflow feedback').isDisabled());
 await page.getByRole('button',{name:'Record session locally'}).click();
 await page.getByText(/0 observed .*1 simulated/).waitFor();
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByText('Download anonymous report').click()]);
 const report=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(report.observed,0);assert.equal(report.simulations,1);
 assert.deepEqual(writes,[]);
});

test('guest exports an edited native action and a validated records table',{timeout:45000},async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();page.setDefaultTimeout(8500);
 await page.goto(origin+'plan/');
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await click('Try a study planner example');await click('Review requirements');await click('Find starters');
 await page.getByRole('button',{name:/Study Planner.*Schedule study sessions/i}).click();
 await click('Customize project');
 await page.getByText('Rename starter labels and actions',{exact:true}).click();
 await page.getByLabel('Add assignment',{exact:true}).fill('Plan lab work');
 await click('Enable saved records');await click('Add field');
 await page.getByLabel('Column label').fill('Room');
 await click('Prepare export');
 await page.getByLabel(/I reviewed the scope/).check();
 const [zip]=await Promise.all([page.waitForEvent('download'),click('Download planned project')]);
 const files=unzipSync(await readFile(await zip.path()));
 assert.match(strFromU8(files['study-planner/client.tsx']),/Plan lab work/);
 assert.equal(JSON.parse(strFromU8(files['local-workspace/records.json']))[0].fields[0].label,'Room');
 assert.match(strFromU8(files['local-workspace/records.sql']),/CREATE TABLE IF NOT EXISTS custom_entries/);
 assert.equal(JSON.parse(strFromU8(files['VERIFICATION_REPORT.json'])).status,'pending');
});

for (const ext of ['txt','md','pdf']) test('Local planner imports '+ext,async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 const text='Faculty approve equipment bookings';
 await page.setContent('<p>'+text+'</p>');
 const buffer=ext==='pdf'?await page.pdf():Buffer.from(text);
 await page.goto(origin+'plan/');
 await page.getByText('Import a brief from TXT, Markdown or PDF').click();
 await page.getByLabel('Local document').setInputFiles({name:'brief.'+ext,mimeType:ext==='pdf'?'application/pdf':'text/plain',buffer});
 await page.getByRole('button',{name:'Use selection'}).click();
 await page.getByRole('button',{name:'Review requirements'}).click();
 assert.equal(await page.getByLabel('Requirement 1',{exact:true}).inputValue(),text);
});

for(const host of ['practice','construction']){
 const catalog=JSON.parse(await readFile('catalog/catalog.json','utf8'));
 const starter=catalog.templates.find(t=>t.id===host);
 for(const config of starter.configurations.filter(c=>c.features?.some(f=>['deadlines','backlog','distribution','trends','history','priority','gaps','progress'].includes(f.split('@')[0])))){
  test('Compose report preset '+config.id,async t=>{
   const origin=await previewOrigin(t,'/ai-starter-kits/');
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage({viewport:{width:390,height:844}});
   page.setDefaultTimeout(7000);
   await page.goto(origin+'plan/');
   await page.getByLabel('Project description').fill(starter.name);
   const click=name=>page.getByRole('button',{name,exact:true}).click();
   await click('Review requirements');
   await click('Find starters');
   await page.getByLabel('All compatible starters').selectOption(host);
   const labels=config.features.map(ref=>catalog.features.find(f=>ref.startsWith(f.id+'@')).label);
   await click(labels.join(' + '));
   await page.getByText(config.id,{exact:true}).first().waitFor();
   for(const name of labels)assert.ok(await page.getByRole('checkbox',{name:new RegExp('^'+name)}).isChecked());
   if(labels.length===1){
    await page.getByRole('checkbox',{name:labels[0],exact:true}).uncheck();
    await page.getByText(starter.defaultConfiguration,{exact:true}).first().waitFor();
   }
   await click('Customize project');
   await page.getByRole('button',{name:'Prepare export'}).waitFor();
  });
 }
}

for(const [log,title] of [['EADDRINUSE','Port'],['TS2345:','Build'],['ERESOLVE','Dependency'],['no such table','Schema'],['SQLITE_READONLY','Storage']]){
 test('Troubleshoot locally '+title,async t=>{
  const origin=await previewOrigin(t,'/ai-starter-kits/');
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.goto(origin+'open/');
  await page.getByText('Diagnose terminal or build errors').click();
  await page.getByLabel('Local log excerpt').fill(log+' private-marker');
  const output=await page.getByLabel('Focused repair prompt').inputValue();
  assert.ok(output.toLowerCase().includes(title.toLowerCase())&&!output.includes('private-marker'));
  await page.getByRole('button',{name:'Clear log'}).click();
  assert.equal(await page.getByLabel('Focused repair prompt').count(),0);
 });
}

for(const [id,person,add,finish,done] of [["exchange", "Borrower", "Check out", "Return", "Returned"], ["rescue", "Partner", "Reserve portion", "Confirm pickup", "Collected"], ["dispatch", "Technician", "Dispatch", "Complete job", "Completed"], ["maintainer", "Issue and contributor", "Add issue", "Resolve issue", "Resolved"], ["shiftboard", "Volunteer", "Enroll", "Check in", "Attended"]]){
 for(const width of [375,1280]){
  test('Board demo '+id+' at '+width,async t=>{
   const origin=await previewOrigin(t,'/ai-starter-kits/');
   const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
   t.after(()=>browser.close());
   const page=await browser.newPage({viewport:{width,height:840}});
   page.setDefaultTimeout(6000);
   await page.goto(origin+'demo/?starter='+id);
   const first=page.locator('.field-board article').first();
   await first.getByLabel(person,{exact:true}).fill('River');
   await first.getByRole('button',{name:add,exact:true}).click();
   await first.getByRole('button',{name:finish,exact:true}).click();
   await first.getByText(new RegExp(done)).waitFor();
   if(id==='maintainer')await first.getByRole('button',{name:'Ship release'}).click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.reload();
   await page.locator('.field-board article').first().waitFor();
   assert.equal(await page.getByText(/River/).count(),0);
  });
 }
}

test('workspace tasks only appear after opening a project in this tab', { timeout: 30_000 }, async t => {
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(7000);
  const panel = page.locator('summary').filter({ hasText: /^Project tasks for / });
  await page.goto(origin);
  await followHeader(page, 'My workspace');
  await page.locator('#saved-heading').waitFor();
  assert.equal(await panel.count(), 0);
  await followHeader(page, 'Browse starters');
  await page.getByRole('searchbox', { name: 'Search starters' }).fill('Task Tracker');
  await page.getByRole('button', { name: 'Task Tracker', exact: true }).click();
  await page.locator('#configure-heading').waitFor();
  await openWorkspaceTasks(page);
  assert.equal(await panel.innerText(), 'Project tasks for Task Tracker');
  await page.reload();
  await page.locator('#saved-heading').waitFor();
  assert.equal(await panel.count(), 0);
});

test('saved projects aligns sign-in and local versions on desktop and mobile',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({reducedMotion:'reduce'});
 page.setDefaultTimeout(7000);
 await page.route('**/api/v1/status',r=>r.fulfill({json:{savedProjects:true,demo:true,providers:[]}}));
 await page.route('**/api/auth/get-session',r=>r.fulfill({contentType:'application/json',body:'null'}));
 await page.goto(origin+'saved/');
 const buttons=page.getByRole('region',{name:'Local test accounts'}).getByRole('button');
 await buttons.first().waitFor();
 assert.deepEqual(await buttons.allInnerTexts(),['User','Admin']);
 const google=page.getByRole('button',{name:'Continue with Google'});
 assert.ok(await google.isDisabled());
 assert.equal(await google.evaluate(button=>document.getElementById(button.getAttribute('aria-describedby'))?.innerText),'Google sign-in is unavailable in this local preview.');
 assert.equal(await page.locator('.workspace-account details').count(),0);
 assert.doesNotMatch(await page.locator('.workspace-account').textContent(),/\.dev\.vars|STUDIO_5/);
 const device=page.locator('summary').filter({hasText:'On this device'});
 for(const width of [1440,320]){
  await page.setViewportSize({width,height:800});
  const cloud=await page.locator('.workspace-account').boundingBox();
  const local=await device.boundingBox();
  assert.ok(Math.abs(cloud.x-local.x)<=1 && Math.abs(cloud.width-local.width)<=2);
  assert.ok(cloud.width<=800);
  const roles=await buttons.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
  assert.equal(roles.length,2);
  assert.equal(new Set(roles).size,width===320?2:1);
  await device.click();
  await page.getByLabel('Version name').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  await device.click();
 }
});

test('local versions survive reload, backup and explicit restore',async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(7000);
 page.on('dialog',dialog=>dialog.accept());
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const open=()=>page.getByText(/^On this device/).click();
 await page.goto(origin+'saved/');
 await open();
 await page.getByLabel('Version name').fill('Campus prototype');
 await click('Save local version');
 await page.getByText('Campus prototype').waitFor();
 const [file]=await Promise.all([page.waitForEvent('download'),click('Back up versions')]);
 await page.reload();await open();
 await click('Delete version');
 await page.getByText('Campus prototype').waitFor({state:'hidden'});
 await page.getByLabel('Restore backup').setInputFiles({name:'versions.json',mimeType:'application/json',buffer:await readFile(await file.path())});
 await page.getByText('Campus prototype').waitFor();
 const bad=JSON.parse(await readFile(await file.path(),'utf8'));
 bad[0].draft.configuration='removed-template';
 await page.getByLabel('Restore backup').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
 await page.getByText(/Invalid backup/).waitFor();
 await click('Open version');
 await page.locator('#configure-heading').waitFor();
 await openWorkspaceTasks(page);
 await page.getByLabel('Remaining task', { exact: true }).waitFor();
});
for(const [size,hours] of [[1,12],[4,24],[2,120]])test('Sprint plan for '+size+' people and '+hours+' hours',async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(9000);
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await page.goto(origin+'plan/');
 await click('Try a study planner example');await click('Review requirements');await click('Find starters');
 await page.getByRole('button',{name:/Study Planner.*Schedule study sessions/i}).click();
 await click('Customize project');await click('Prepare export');
 await page.getByText('Hackathon and coursework planner').click();
 await page.getByLabel('Time available').selectOption(String(hours));
 await page.getByRole('combobox',{name:'Team size',exact:true}).selectOption(String(size));
 const [file]=await Promise.all([page.waitForEvent('download'),click('Download sprint plan')]);
 const text=await readFile(await file.path(),'utf8');
 assert.ok(text.includes(hours+' hour sprint')&&text.includes(size+' contributors')&&text.includes('prompts/task-'));
});


test('benchmark viewer filters estimates and keeps matched usage reports on device',async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:810}});
 page.setDefaultTimeout(9000);
 const writes=[];
 page.on('request',r=>{if(r.method()!=='GET'||r.url().includes('usage-local-probe'))writes.push(r.method())});
 await page.goto(origin);
 await page.getByRole('link',{name:'Compare token usage'}).click();
 const menu=page.getByRole('button',{name:'Menu',exact:true});
 await menu.click();
 await page.getByRole('button',{name:'Dark theme'}).click();
 await menu.click();
 const button=page.getByRole('button',{name:'Explore benchmark cases'});
 await page.route('**/context-benchmark.json',r=>r.abort(),{times:1});
 await button.click();
 await page.getByText(/Cases are unavailable/).waitFor();
 await button.click();
 await page.getByText(/150 cases .*94% file coverage/).waitFor();
 await page.getByLabel('Input budget').selectOption('2000');
 await page.getByText(/50 cases/).waitFor();
 await page.getByText('Missing expected files only').click();
 assert.ok(await page.locator('.case-results details').count()<50);
 await page.getByLabel('Find a task or preset').fill('no-such-task');
 await page.getByText(/No matching cases/).waitFor();
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByText('Download blank worksheet').click()]);
 const csv=(await readFile(await file.path(),'utf8')).split('\n').map((r,i)=>i?r.split(',').slice(0,2).join(',')+',usage-local-probe,M,A,N,C,true,100,20,5,0,12':r).join('\n');
 const upload=text=>page.getByLabel('Import usage CSV').setInputFiles({name:'usage.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
 await upload(csv);
 await page.getByText(/1 matched group/).waitFor();
 assert.equal(await page.getByText('120 tokens').count(),5);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await upload(csv.replace('true','false'));
 await page.getByText(/four successful modes/).waitFor();
 assert.equal(await page.getByText('120 tokens').count(),0);
 assert.deepEqual(writes,[]);
});
test('failed panel download leaves navigation available',async t=>{
 const origin=await previewOrigin(t,'/ai-starter-kits/');
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(8000);
 await page.route('**/assets/trials-*.js',r=>r.abort());
 await page.goto(origin+'trials/');
 await page.getByText('This section could not open').waitFor();
 await page.getByRole('link',{name:'Return to catalog'}).click();
 await page.locator('#browse-heading').waitFor();
});


test('Google sign-in returns to the editor session and synchronizes sign-out',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(8000);
 const context=page.context();
 let user=null;
 await context.route('**/api/v1/status',r=>r.fulfill({json:{savedProjects:true,providers:['google','github']}}));
 await context.route('**/api/auth/get-session',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(user?{user}:null)}));
 await context.route('**/api/v1/projects',r=>r.fulfill({json:{projects:[]}}));
 await context.route('**/api/auth/sign-in/social',r=>{
  assert.equal(r.request().postDataJSON().provider,'google');
  return r.fulfill({json:{url:'https://accounts.google.com/test'}});
 });
 await context.route('https://accounts.google.com/test',r=>{
  user={id:'fixture',name:'Ada'};
  return r.fulfill({status:302,headers:{location:origin+'login/?complete=1'}});
 });
 await context.route('**/api/auth/sign-out',r=>{user=null;return r.fulfill({json:{success:true}})});
 await page.goto(origin+'saved/');
 await page.getByText('Continue with Google').waitFor();
 assert.equal(await page.locator('.auth-options button').first().innerText(),'Continue with Google');
 assert.equal(await page.getByRole('region',{name:'Local test accounts'}).count(),0);
 await page.getByText('Continue with Google').click();
 await page.getByText('Save current draft',{exact:true}).waitFor();
 await page.getByLabel('Profile',{exact:true}).click();
 await page.locator('header').getByText('Sign out').click();
 await page.getByText('Continue with Google').waitFor();
 assert.equal(await page.locator('header').getByText('Log in').count(),1);
});


test('Cancelled provider linking preserves the current login, then expiry clears private controls',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(10000);
 const context=page.context();
 let session={user:{id:'fixture',name:'Ada',email:'sample@example.test'}};
 await context.route('**/api/v1/status',r=>r.fulfill({json:{savedProjects:true,providers:['google','github']}}));
 await context.route('**/api/auth/get-session',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(session)}));
 await context.route('**/api/auth/list-accounts',r=>r.fulfill({json:[{providerId:'github'}]}));
 await context.route('**/api/auth/list-sessions',r=>r.fulfill({json:[{}]}));
 await context.route('**/api/auth/link-social',r=>r.fulfill({json:{url:'https://accounts.google.com/mock-cancel'}}));
 await context.route('https://accounts.google.com/mock-cancel',r=>r.fulfill({status:302,headers:{location:origin+'login/?failed=1'}}));
 await page.goto(origin+'login/');
 await page.getByText('Disconnect GitHub').waitFor();
 assert.ok(await page.getByText('Disconnect GitHub').isDisabled());
 const popup=context.waitForEvent('page');
 await page.getByText('Connect Google',{exact:true}).click();
 const cancelled=await popup;
 await cancelled.getByText(/Sign-in was cancelled/).waitFor();
 await cancelled.close();
 await page.getByText(/Connection cancelled/).waitFor();
 await page.getByLabel('Profile',{exact:true}).click();
 await page.keyboard.press('Escape');
 assert.ok(!await page.locator('details.account-menu').evaluate(e=>e.open));
 session=null;
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.getByText('Continue with Google').waitFor();
 assert.equal(await page.getByLabel('Profile',{exact:true}).count(),0);
});

test('coding prompt is ready without input and optional delivery tasks stay private', {timeout:30000}, async t=>{
  const origin = await previewOrigin(t);
  const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:360,height:820},reducedMotion:'reduce'});
  page.setDefaultTimeout(9000);
  await page.goto(origin+'build/?configuration=resume-analyzer-local');
  const requests=[];
  page.on('request',r=>{
    const url = new URL(r.url());
    if (url.origin!==new URL(origin).origin || url.pathname.startsWith('/api/') || r.method()!=='GET') requests.push(r.method() + ' ' + r.url());
  });
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async text=>{window.copiedPrompt=text;}
  }}));
  const starter = page.getByRole('region',{name:'Starter prompt'});
  const ready = await starter.locator('p').textContent();
  assert.match(ready,/AI Resume Analyzer.*Node.js and SQLite/);
  assert.match(ready,/saved review/i);
  assert.equal(await starter.locator('input,textarea,select,form').count(),0);
  assert.equal(await starter.getByRole('button').count(),1);
  assert.equal(await page.locator('#configure-panel .handoff, #configure-panel .delivery-panel, #remaining-task').count(),0);
  assert.equal(await page.getByText('Manage delivery tasks',{exact:true}).count(),0);
  await starter.getByRole('button',{name:'Copy prompt',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.copiedPrompt),ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await openWorkspaceTasks(page);
  const input = page.getByLabel('Remaining task',{exact:true});
  const generate = page.getByRole('button',{name:'Add task',exact:true});
  for(const vague of ['create it','fcgvhbjnkm']){
    await input.fill(vague);
    assert.ok(await generate.isDisabled());
    await page.getByText(/Name the feature/).waitFor();
  }
  await input.fill('Show a resume score for each role');
  await page.getByLabel('Acceptance checks (optional, one per line)').fill('Round to a whole number.');
  await generate.click();
  const output = page.getByLabel('Selected task prompt');
  const prompt = await output.textContent();
  assert.match(prompt,/resume-analyzer-local/);
  assert.match(prompt,/Round to a whole number/);
  assert.match(prompt,/repeated keywords/);
  assert.match(prompt,/resume-analyzer\/analysis\.ts/);
  assert.doesNotMatch(prompt,/fcgvhbjnkm/);
  const copy = page.getByRole('button',{name:'Copy task instructions',exact:true});
  await copy.click();
  assert.equal(await page.evaluate(()=>window.copiedPrompt),prompt);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('button',{name:'Edit task 1'}).click();
  assert.equal(await copy.count(),0);
  await input.fill('Filter saved reviews by target role');
  await page.getByRole('button',{name:'Update task'}).click();
  await output.filter({hasText:'Clear the query'}).waitFor();
  assert.doesNotMatch(await output.textContent(),/repeated keywords/);

  await page.getByRole('button',{name:'Review project and first prompt'}).click();
  await page.getByText('Review the change and acceptance checks',{exact:true}).click();
  assert.equal(await page.getByLabel('Task in project ZIP').textContent(),await output.textContent());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('link', { name: 'Return to download' }).click();
  assert.equal(await starter.locator('p').textContent(),ready);
  assert.equal(await page.locator('#remaining-task, #configure-panel .delivery-panel').count(),0);
  assert.deepEqual(requests, [workspaceStatus(origin)]);
});

test('blocked Google pop-up offers an explicit same-tab login without copying draft data',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(8000);
 await page.addInitScript(()=>{window.open=()=>null;});
 let user=null,attempts=0;
 await page.route('**/api/v1/status',r=>r.fulfill({json:{savedProjects:true,providers:['google']}}));
 await page.route('**/api/auth/get-session',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(user?{user}:null)}));
 await page.route('**/api/auth/list-*',r=>r.fulfill({json:[]}));
 await page.route('**/api/auth/sign-in/social',r=>{
  attempts++;
  assert.deepEqual(r.request().postDataJSON(),{provider:'google',disableRedirect:true,callbackURL:origin+'login/',errorCallbackURL:origin+'login/?failed=1'});
  return r.fulfill({json:{url:'https://accounts.google.com/test'}});
 });
 await page.route('https://accounts.google.com/test',r=>{
  user={id:'local',name:'Local'};
  return r.fulfill({status:302,headers:{location:origin+'login/'}});
 });
 await page.goto(origin+'login/');
 await page.getByRole('button',{name:'Continue with Google',exact:true}).click();
 await page.getByText(/browser blocked/).waitFor();
 assert.equal(attempts,0);
 await page.getByRole('button',{name:'Continue with Google in this tab'}).click();
 await page.getByRole('heading',{name:'Account settings'}).waitFor();
 assert.equal(attempts,1);
});

test('every starter selects the exact ZIP, setup and prompt on a phone', {timeout:120000},async t=>{
  const catalog=JSON.parse(await readFile(new URL('../catalog/catalog.json',import.meta.url),'utf8'));
  const features=new Map(catalog.features.map(f=>[f.id,f.label]));
  const origin=await previewOrigin(t,'/ai-starter-kits/');
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:360,height:810},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'build/?configuration=tracker-local');
  const panel=page.locator('#export-heading');
  await panel.waitFor();
  for(const template of catalog.templates){
    await page.evaluate(id=>{
      history.pushState(null,'','?configuration='+id);
      dispatchEvent(new PopStateEvent('popstate'));
    },template.defaultConfiguration);
    const zip=panel.locator('.export-summary');
    await zip.getByText(template.defaultConfiguration+'.zip',{exact:true}).waitFor();
    assert.equal(await page.getByText('Download options', { exact: true }).count(), 0, template.id);
    assert.equal(await panel.getByRole('button', { name: 'Download project ZIP', exact: true }).count(), 1, template.id);
    const buttons=panel.locator('.configuration-presets button');
    const multi=template.configurations.length>1;
    assert.equal(await buttons.count(),multi?template.configurations.length:0,template.id);
    if(multi)assert.equal(new Set(await buttons.allInnerTexts()).size,template.configurations.length,template.id);
    for(const [i,config] of template.configurations.entries()){
      if(multi)await buttons.nth(i).press('Enter');
      await zip.getByText(config.id+'.zip',{exact:true}).waitFor();
      assert.equal(new URL(page.url()).searchParams.get('configuration'),config.id);
      assert.equal(await panel.locator('.export-panel').count(),1,config.id);
      assert.equal(await page.locator('#configure-panel .handoff, #configure-panel .delivery-panel, #remaining-task').count(),0,config.id);
      const commands=await panel.locator('.command-block pre').innerText();
      assert.ok(commands.includes(config.modules.deployment.startsWith('docker-compose@')?'docker compose up':'npm start'),config.id);
      const summary=await zip.innerText(),prompt=await panel.locator('.starter-prompt p').innerText();
      assert.ok(prompt.includes(template.name)&&prompt.includes('PROJECT.md'),config.id);
      for(const ref of config.features??[]){
        const label=features.get(ref.split('@')[0]);
        assert.ok(summary.includes(label)&&prompt.includes(label),config.id);
      }
      assert.ok(await panel.getByRole('button',{name:'Download project ZIP'}).isEnabled(),config.id);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),config.id);
    }
    if(multi){
      const reset=panel.getByRole('button',{name:'Reset to default'});
      if(await reset.isEnabled())await reset.click();
      await zip.getByText(template.defaultConfiguration+'.zip',{exact:true}).waitFor();
    }
  }
  assert.deepEqual(errors,[]);
});

test('configuration previews, shared links and exports agree after changing a feature set', async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({acceptDownloads:true});
  page.setDefaultTimeout(8000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}}));
  await page.goto(origin+'build/?configuration=practice-local');
  const panel=page.locator('#export-heading');
  const click=name=>panel.getByRole('button',{name,exact:true}).click();
  await panel.getByLabel('Project name').fill('Private project title');
  await click('Preview file tree');
  await panel.getByLabel('Archive file tree').waitFor();
  await click('Progress dashboard + Upcoming deadlines');
  assert.equal(await panel.getByLabel('Archive file tree').count(),0);
  await click('Copy configuration link');
  const shared=await page.evaluate(()=>window.copied);
  assert.equal(shared,origin+'build/?configuration=practice-local-progress-deadlines');
  await click('Copy setup commands');
  assert.equal(await page.evaluate(()=>window.copied),await panel.locator('.command-block pre').innerText());
  await panel.getByText('Check your first workflow').click();
  await panel.getByText(/Use PROJECT_PLAN.md/).waitFor();
  await click('Preview file tree');
  const paths=(await panel.getByLabel('Archive file tree').innerText()).trim().split('\n');
  const [download]=await Promise.all([page.waitForEvent('download'),click('Download project ZIP')]);
  const files=unzipSync(await readFile(await download.path()));
  assert.deepEqual(paths.sort(),Object.keys(files).sort());
  for(const file of ['PROJECT.md','AGENTS.md','PROJECT_PLAN.md']){
    const text=strFromU8(files[file]);
    assert.match(text,/Progress dashboard/);
    assert.match(text,/Upcoming deadlines/);
  }
  assert.match(strFromU8(files['PROJECT.md']),/Private project title/);
  await page.goto(shared);
  assert.equal(await panel.getByLabel('Project name').inputValue(),'');
  assert.equal(await panel.getByRole('group',{name:'Tested configurations'}).getByRole('button',{pressed:true}).innerText(),'Progress dashboard + Upcoming deadlines');
  assert.deepEqual(await panel.locator('.composer').getByRole('button',{pressed:true}).allInnerTexts(),['✓ Upcoming deadlines','✓ Progress dashboard']);
});

test('dark surfaces follow the system until the visitor chooses a theme', async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({colorScheme:'dark',reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  await page.route('**/api/v1/status',r=>r.fulfill({json:{savedProjects:true,demo:false,providers:['google']}}));
  await page.route('**/api/auth/get-session',r=>r.fulfill({contentType:'application/json',body:'null'}));
  for(const [path,selector] of [['docs/','.docs-hero'],['community/','.community-hero'],['saved/','.google-login']]){
    await page.goto(origin+path);
    await page.locator('html[data-mode=night]').waitFor();
    const colors=await page.locator(selector).evaluate(el=>{
      const style=getComputedStyle(el);
      return [style.backgroundColor,style.color].map(color=>color.match(/[\d.]+/g).map(Number));
    });
    const [background,foreground]=colors;
    assert.ok(background.slice(0,3).every(channel=>channel<80) && background[3]!==0,selector);
    assert.ok(foreground.slice(0,3).every(channel=>channel>150),selector);
  }
  await page.emulateMedia({colorScheme:'light'});
  await page.locator('html[data-mode=day]').waitFor();
  await page.getByRole('button',{name:'Dark theme'}).click();
  await page.emulateMedia({colorScheme:'dark'});
  await page.emulateMedia({colorScheme:'light'});
  await page.reload();
  await page.locator('html[data-mode=night]').waitFor();
});

test('theme follows first preference, persists and stays usable in the mobile menu', async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({colorScheme:'light'});
  page.setDefaultTimeout(7000);
  await page.goto(origin);
  const toggle=page.getByRole('button',{name:'Dark theme'});
  await toggle.click();
  await page.reload();
  await page.locator('html[data-mode=night]').waitFor();
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  for(const width of [1440,1110,1024,768,360,320]){
    await page.setViewportSize({width,height:800});
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);

  }
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  await toggle.click();
  assert.equal(await page.locator('html').getAttribute('data-mode'),'day');
});

test('account page shows verified identity and protects the remaining login on mobile',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:780},colorScheme:'dark'});
 page.setDefaultTimeout(8000);
 const accounts=[{id:'g',providerId:'google'},{id:'h',providerId:'github'}];
 const sessions=[{},{}];
 await page.route('**/api/v1/status',r=>r.fulfill({json:{savedProjects:true,providers:['google','github']}}));
 await page.route('**/api/auth/get-session',r=>r.fulfill({json:{user:{id:'fixture',emailVerified:true,email:'person@example.test',name:'Test User'}}}));
 await page.route('**/api/auth/list-accounts',r=>r.fulfill({json:accounts}));
 await page.route('**/api/auth/list-sessions',r=>r.fulfill({json:sessions}));
 await page.route('**/api/auth/unlink-account',r=>{
   assert.deepEqual(r.request().postDataJSON(),{accountId:'h'});
   accounts.pop();return r.fulfill({json:{status:true}});
 });
 await page.route('**/api/auth/revoke-other-sessions',r=>{sessions.pop();return r.fulfill({json:{status:true}})});
 await page.goto(origin+'login/');
 await page.getByText('Verified email',{exact:true}).waitFor();
 const header=page.locator('.site-header');
 const profile=header.getByLabel('Profile',{exact:true});
 const dashboard=header.getByRole('link',{name:'Dashboard',exact:true});
 for(const width of [1440,320]){
   await page.setViewportSize({width,height:780});
   assert.equal(await dashboard.count(),0);
   await profile.click();
   assert.equal(await dashboard.count(),1);
   assert.equal(await dashboard.getAttribute('href'),origin+'dashboard/');
   await profile.click();
 }
 await page.getByText('Open community submissions').waitFor();
 await page.getByText('Sign out other devices').click();
 await page.getByText('1 active session').waitFor();
 await page.getByText('Disconnect GitHub').click();
 await page.getByText('Connect GitHub',{exact:true}).waitFor();
 assert.ok(await page.getByText('Disconnect Google').isDisabled());
 assert.equal(await page.getByText('Open community submissions').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('standalone discovery, favorites, comparison, export and local continuation', {timeout:60000},async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  await page.goto(origin+'catalog/');
  await page.getByLabel('Project brief',{exact:true}).fill('Python survey ratings in DuckDB');
  await page.getByRole('button',{name:'Find starters'}).click();
  await page.getByRole('link',{name:'Review SurveyLab',exact:true}).click();
  await page.getByRole('button',{name:'Favorite',exact:true}).click();
  await page.getByRole('button',{name:'Compare',exact:true}).click();
  await page.locator('.starter-overview .back-to-catalog').click();
  await page.getByRole('link',{name:'Open SurveyLab',exact:true}).click();
  await page.getByRole('button',{name:'Remove favorite'}).waitFor();
  const [zip]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download project ZIP'}).click()]);
  await openProjectTools(page);
  const region=page.getByRole('region',{name:'Open existing project'});
  await region.getByLabel('Project ZIP').setInputFiles({name:'survey.zip',mimeType:'application/zip',buffer:await readFile(await zip.path())});
  await region.getByText('No file changes detected.').waitFor();
  await region.getByText('Quick single-file handoff',{exact:true}).click();
  await region.getByLabel('Next change').fill('Display survey group sizes');
  await region.getByLabel('Expected result').fill('Show one count per group');
  const [packet]=await Promise.all([page.waitForEvent('download'),region.getByRole('button',{name:'Download next task'}).click()]);
  const files=unzipSync(await readFile(await packet.path()));
  assert.deepEqual(Object.keys(files),['NEXT_TASK.md']);
  assert.match(strFromU8(files['NEXT_TASK.md']),/Show one count per group/);
});

test('external workspace isolates apps, reviews changed code and skips only supplied files', {timeout:60000}, async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:360,height:800}});
 page.setDefaultTimeout(12000);
 const writes=[],errors=[];
 page.on('request',r=>{if(r.method()!=='GET')writes.push(r.url())});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'open/');
 let prior;
 const load=async n=>{
  const files=new Map([['a/package.json','{}'],['a/cart.ts','export const cart='+n],
   ['a/cart.test.ts','import {cart} from "./cart"; console.log(cart)'],['b/cart.ts','PRIVATE_SENTINEL']]);
  if(n===1)prior=Buffer.from(archiveProject(files));
  await page.getByLabel('Project ZIP',{exact:true}).setInputFiles({name:'demo.zip',mimeType:'application/zip',buffer:Buffer.from(archiveProject(files))});
  await page.getByLabel('Application folder').selectOption('a/');
 };
 await load(1);
 const nav=page.getByRole('navigation',{name:'Continue project sections'});
 await nav.getByText('Architecture',{exact:true}).waitFor();
 assert.deepEqual(await nav.locator('a').allTextContents(),['Overview','Architecture','Changes','Recovery','Verification','Tasks','AI handoff','Context','Usage','History']);
 assert.ok(await nav.locator('a').evaluateAll(links=>links.every(a=>a.offsetHeight>=44)));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const click=label=>page.getByText(label,{exact:true}).click();
 await click('Remaining work planner');
 await page.getByLabel('One remaining change').fill('Change cart');
 await page.getByLabel('How will you check it?').fill('Expect two');
 await page.getByLabel(/Include reviewed source/).check();
 const [download]=await Promise.all([page.waitForEvent('download'),click('Download reviewed work')]);
 const docs=unzipSync(await readFile(await download.path()));
 assert.match(strFromU8(docs['review/NEXT_TASK.md']),/cart=1/);
 for(const text of Object.values(docs))assert.doesNotMatch(strFromU8(text),/PRIVATE_SENTINEL/);
 await load(2);
 await page.locator('#studio-changes summary').first().click();
 await page.getByLabel('Compare task baseline or backup').setInputFiles({name:'before.json',mimeType:'application/json',buffer:Buffer.from(docs['review/TASK_BASELINE.json'])});
 await page.getByText(/Modified .* a\/cart.ts/).first().waitFor();
 const upload=page.getByLabel(/Previous project ZIP/);
 await upload.setInputFiles({name:'wrong.zip',mimeType:'application/zip',buffer:Buffer.from(archiveProject(new Map([['a/cart.ts','wrong']])) )});
 await page.getByText(/Choose the unchanged ZIP/).waitFor();
 await upload.setInputFiles({name:'before.zip',mimeType:'application/zip',buffer:prior});
 await page.getByText(/Earlier source matched/).waitFor();
 await page.locator('#studio-recovery summary').click();
 await page.getByLabel('Decision for a/cart.ts').selectOption('Restore');
 await page.getByLabel('I reviewed these whole-file changes.').check();
 const [restored]=await Promise.all([page.waitForEvent('download'),click('Download recovered ZIP')]);
 const restoredFiles=unzipSync(await readFile(await restored.path()));
 assert.equal(strFromU8(restoredFiles['a/cart.ts']),'export const cart=1');
 assert.equal(strFromU8(restoredFiles['b/cart.ts']),'PRIVATE_SENTINEL');
 await click('Remaining work planner');
 await click('Revisit referenced task');
 await page.getByLabel('Handoff mode').selectOption('Continue session');
 await page.getByLabel(/Include reviewed source/).check();
 const prompt=await page.locator('#studio-task pre.guide').innerText();
 assert.match(prompt,/cart=2/);
 assert.doesNotMatch(prompt,/console.log/);
 await page.getByLabel('Handoff mode').selectOption('Repair');
 await page.getByLabel('Local result (user reported)').selectOption('Failed');
 await page.getByLabel('Command or failure').fill('Unit check failed on cart');
 assert.match(await page.locator('#studio-task pre.guide').innerText(),/Unit check failed on cart/);
 await page.getByLabel('Command or failure').fill('token=private_example');
 await page.getByText(/Remove possible credentials/).waitFor();
 assert.equal(await page.getByText('Download reviewed work').count(),0);
 await page.getByLabel('Command or failure').fill('');
 await click('Progress, verification and presentation');
 await page.getByLabel('Checkpoint name').fill('Laptop demo');
 await page.getByLabel('Design decisions').fill('Use integer quantities');
 await click('Save checkpoint');
 await page.getByText('Checkpoint saved on this device.').waitFor();
 await load(3);
 await click('Progress, verification and presentation');
 assert.equal(await page.getByLabel('Design decisions').inputValue(),'');
 await click('Resume a different copy or legacy project');
 await page.getByText(/Use Laptop demo/).click();
 assert.equal(await page.getByLabel('Design decisions').inputValue(),'Use integer quantities');
 await page.getByText(/Previous evidence is stale/).waitFor();
 assert.deepEqual(errors,[]);
 assert.deepEqual(writes,[]);
});

test('add a feature to an edited ZIP, resolve a collision and reopen the new baseline',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:840}});
 page.setDefaultTimeout(12000);
 const {createCatalog}=await import('../catalog/engine.mjs');
 const {composeProject,sourcePaths}=await import('../catalog/compose.mjs');
 const text=async p=>(await readFile(p,'utf8')).replaceAll('\r','');
 const catalog=createCatalog(JSON.parse(await text('catalog/catalog.json')));
 const sources=Object.fromEntries(await Promise.all(sourcePaths(catalog).map(async p=>[p,await text(p)])));
 const files=await stampProject(composeProject(catalog,sources,'study-planner-local',{tasks:[]}));
 files.set('notes.txt','Custom note');
 files.set('features/calendar.mjs','custom calendar');
 await page.goto(new URL('open/',origin).href);
 const load=buffer=>page.getByLabel('Project ZIP',{exact:true}).setInputFiles({name:'planner.zip',mimeType:'application/zip',buffer});
 for(let i=0;i<3;i++){
  await load(Buffer.from(archiveProject(files)));
  await page.getByText(/Reading project files/).waitFor({state:'hidden'});
  await page.getByLabel('Features to add').waitFor();
  assert.equal(await page.getByLabel('Features to add').count(),1);
 }
 await page.getByLabel('Features to add').selectOption('study-planner-local-calendar');
 await page.getByText('Preview upgrade',{exact:true}).click();
 const download=page.getByRole('button',{name:'Download upgraded ZIP'});
 await download.waitFor();
 assert.ok(await download.isDisabled());
 await page.getByLabel('Resolve features/calendar.mjs').selectOption('replace');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const pending=page.waitForEvent('download');
 await download.click();
 const bytes=await readFile(await (await pending).path());
 const result=unzipSync(bytes);
 assert.equal(strFromU8(result['notes.txt']),'Custom note');
 assert.equal(strFromU8(result['upgrade-backups/1/features/calendar.mjs.txt']),'custom calendar');
 assert.ok(result['UPGRADE_REPORT.md']);
 await load(bytes);
 await page.getByText(/Installed in study-planner-local-calendar/).waitFor();
});

test('recovery demo preserves the requested change, exports decisions and prepares one repair',async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:360,height:840}});
 page.setDefaultTimeout(12000);
 const writes=[];
 page.on('request',req=>{if(req.method()!=='GET')writes.push(req.method())});
 await page.goto(origin+'open/');
 const click=name=>page.getByText(name,{exact:true}).click();
 await click('Try recovery with sample files');
 await page.getByLabel('Decision for src/auth.js').selectOption('Restore');
 const button=page.getByRole('button',{name:'Download recovered ZIP'});
 assert.ok(await button.isDisabled());
 await page.getByLabel('I reviewed these whole-file changes.').check();
 const [zip]=await Promise.all([page.waitForEvent('download'),button.click()]);
 const files=unzipSync(await readFile(await zip.path()));
 assert.match(strFromU8(files['src/auth.js']),/owner/);
 assert.match(strFromU8(files['src/dashboard.js']),/Weekly/);
 await page.locator('#studio-verification summary').click();
 await page.getByRole('combobox',{name:'Regression checks',exact:true}).selectOption('Failed');
 const [report]=await Promise.all([page.waitForEvent('download'),click('Download development report')]);
 const json=JSON.parse(await readFile(await report.path(),'utf8'));
 assert.equal(json.selfReported.at(-1).result,'Failed');
 await click('Prepare focused repair');
 await page.getByLabel('Input budget').selectOption('2000');
 await page.getByLabel(/Include reviewed source/).waitFor();
 const [work]=await Promise.all([page.waitForEvent('download'),click('Download reviewed work')]);
 const docs=unzipSync(await readFile(await work.path()));
 assert.match(strFromU8(docs['review/REPAIR_PLAN.md']),/Regression checks/);
 assert.doesNotMatch(strFromU8(docs['review/NEXT_TASK.md']),/export const/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(writes,[]);
});

test('shared ZIP to conflict resolution and fresh readiness on mobile', {timeout:60000}, async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:820},colorScheme:'dark'});
 page.setDefaultTimeout(12000);
 const writes=[];
 page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
 await page.goto(origin+'open/');
 const panel=page.locator('.tm-panel');
 await panel.getByText('Combine team changes').press('Enter');
 const zip=async(label,bytes)=>panel.getByLabel(label).setInputFiles({name:'copy.zip',mimeType:'application/zip',buffer:Buffer.from(bytes)});
 const base=await stampProject(new Map([['project.json',JSON.stringify({schemaVersion:1,configuration:'demo',template:'demo@1.0.0'})],['page.txt','original']]));
 const [prepared]=await Promise.all([page.waitForEvent('download'),zip('Prepare shared ZIP',archiveProject(base))]);
 const bytes=await readFile(await prepared.path());
 const copy=text=>archiveProject(new Map(Object.entries(unzipSync(bytes))).set('page.txt',text));
 await zip('Original team ZIP',bytes);
 await zip('Teammate A',copy('first'));
 await zip('Teammate B',copy('second'));
 await panel.getByText('Compare team files').click();
 const prepare=panel.getByText('Prepare combined project');
 await panel.locator('summary').filter({hasText:'page.txt'}).click();
 assert.ok(await prepare.isDisabled());
 await panel.getByLabel('Use file from').selectOption('B');
 await prepare.click();
 const [combined]=await Promise.all([page.waitForEvent('download'),panel.getByText('Download combined ZIP').click()]);
 assert.equal(strFromU8(unzipSync(await readFile(await combined.path()))['page.txt']),'second');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.setViewportSize({width:1280,height:800});
 await panel.getByLabel('Use file from').selectOption('A');
 assert.equal(await panel.getByText('Download combined ZIP').count(),0);
 assert.deepEqual(writes,[]);
});

test('guide saves only marked steps, rejects unrelated reports and targets the first repair',{timeout:45000},async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:820},colorScheme:'dark'});
 page.setDefaultTimeout(9000);
 const writes=[];
 page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
 await page.goto(origin+'starter/?id=sensorpulse');
 const panel=page.locator('#first-run');
 await panel.locator('summary').press('Enter');
 await panel.getByLabel('Guide platform').selectOption('Linux');
 await panel.getByText('Mark done and continue').click();
 await panel.getByText('python3.13 -m venv .venv',{exact:true}).waitFor();
 await panel.getByText('Save checklist',{exact:true}).click();
 await page.reload();
 await panel.locator('summary').click();
 await panel.getByText('1/6 marked by you.',{exact:false}).waitFor();
 await panel.getByRole('button',{name:/Configure/}).click();
 const report=(configuration,failures)=>panel.getByLabel('Review SETUP_REPORT.json').setInputFiles({
  name:'SETUP_REPORT.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({configuration,mode:'standalone',version:1,failures}))});
 await report('other',[]);
 await panel.getByRole('alert').waitFor();
 await report('sensorpulse',['packages','port']);
 await panel.getByText(/Only address the packages check/).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await report('sensorpulse',[]);
 await panel.getByText(/Setup checks passed/).waitFor();
 assert.equal(await panel.getByText('Copy setup prompt').count(),0);
 await panel.getByText('Clear checklist').click();
 await page.setViewportSize({width:1280,height:860});
 await page.emulateMedia({colorScheme:'light'});
 await panel.getByText('0/6 marked by you.',{exact:false}).waitFor();
 assert.deepEqual(writes,[]);
});

test('local project tracks reported usage separately from a continuation bundle',{timeout:90000},async t=>{
 const url=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
const p=await browser.newPage({viewport:{width:375,height:820}});
p.setDefaultTimeout(20000);

const download=async name=>{
 const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name,exact:true}).click()]);
 return readFile(await dl.path());
};
 const id='loglens';
 await p.goto(url+'starter/?id='+id);
 const buffer=await download('Download project ZIP');
 await p.goto(url+'open/');
 await p.getByLabel('Project ZIP',{exact:true}).setInputFiles({name:'check.zip',mimeType:'application/zip',buffer});
 await p.getByText('Build task-specific AI context',{exact:true}).click();
 const panel=p.locator('.focus-tool');
 await panel.getByLabel('Task mode').selectOption('Write tests');
 await panel.locator('textarea').first().fill('Test the first project workflow.');
 const selected=unzipSync(await download('Download task bundle'));
 const report=JSON.parse(strFromU8(selected['SELECTION.json']));
 assert.ok(report.paths.length>0&&report.tokens<=4000);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 p.once('dialog',d=>d.accept());
 await panel.getByLabel('Continue from SELECTION.json').setInputFiles({name:'SELECTION.json',mimeType:'application/json',buffer:Buffer.from(selected['SELECTION.json'])});
 await panel.getByText(/Already supplied/).waitFor();
 const usage=p.locator('#studio-usage');
 await usage.locator('summary').first().click();
 await usage.getByText('Record a session').click();
 for(const [k,v] of Object.entries({task:'t',session:'one',agent:'Codex',model:'sample',environment:'dev',checks:'test',input:'250',output:'70',seconds:'55'}))await usage.locator('[name='+k+']').fill(v);
 await usage.getByText('Save usage').click();
 await usage.getByText(/320 reported tokens/).waitFor();
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const history=JSON.parse((await download('Export usage JSON')).toString());
 assert.equal(history.runs.length,1);
 const memory=p.locator('#studio-memory');
 if(!await memory.evaluate(el=>el.open))await memory.locator('summary').first().click();
 const docs=unzipSync(await download('Download continuation notes'));
 assert.equal(Object.keys(docs).length,8);
 assert.ok(docs['PROJECT.md']&&docs['CONTINUE.md']);
 await p.goto(url+'dashboard/');
 await p.locator('#studio-usage > summary').click();
 await p.getByText(/320 reported tokens/).waitFor();
});

test('studio18 review a changed ZIP and restore a source-free backup',{timeout:90000},async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:820}});
 page.setDefaultTimeout(14000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'open/');
 const load=(label,n)=>page.getByLabel(label,{exact:true}).setInputFiles({name:'local.zip',mimeType:'application/zip',
  buffer:Buffer.from(archiveProject(new Map([['app.js','export const markerValue='+n],['test.js','import {markerValue} from "./app.js"']])))});
 const desk=page.locator('.desk18');
 await load('Project ZIP',1);
 await desk.getByLabel('Feature goal').fill('Save cart');
 await desk.getByText('Suggest next tasks').click();
 await desk.getByText('Save workspace locally').click();
 await desk.getByText('Workspace saved locally.').waitFor();
 await page.getByText('Refresh project and review changes').click();
 await load('Updated ZIP',2);
 await page.getByText('Accept reviewed copy').click();
 await page.getByText('Compare before opening').waitFor({state:'hidden'});
 await desk.getByText(/1 file changes?/).waitFor();
 assert.equal(await desk.getByLabel('Feature goal').inputValue(),'Save cart');
 await desk.locator('summary').nth(1).click();
 await desk.getByText('Review this task with AI context').first().click();
 await page.locator('#studio-focused[open]').waitFor();
 const [download]=await Promise.all([page.waitForEvent('download'),desk.getByText('Download workspace backup').click()]);
 const buffer=await readFile(await download.path());
 assert.ok(!buffer.toString().includes('markerValue'));
 assert.equal(JSON.parse(buffer).goal,'Save cart');
 await page.reload();
 await page.getByText(/Recent workspaces · 1/).click();
 await page.getByLabel('Restore WORKSPACE.json').setInputFiles({name:'WORKSPACE.json',mimeType:'application/json',buffer});
 await page.getByText('Cancel restore').waitFor();
 await load('Project ZIP',2);
 await page.getByText('Accept reviewed copy').click();
 await desk.waitFor();
 assert.equal(await desk.getByLabel('Feature goal').inputValue(),'Save cart');
 assert.deepEqual(errors,[]);
});

test('Studio 19 finder and six workflow previews match exported documents',{timeout:150000},async t=>{
 const origin=await previewOrigin(t);
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:850},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(12000);
 await page.goto(origin);
 const finder=page.locator('#find-starter');
 await finder.getByLabel('Describe your project').fill('schedule shift coverage');
 await finder.getByRole('button',{name:'Python'}).click();
 await finder.getByRole('link',{name:/ShiftPilot/}).waitFor();
 for(const id of ['grocery','study-planner','employees','pdf-chat','carbonscope','examseat']){
  await page.goto(origin+'starter/?id='+id);
  const react=!['examseat','carbonscope'].includes(id);
  if(react)await page.getByRole('link',{name:'Configure starter',exact:true}).click();
  const sample=page.locator('#try19');
  await sample.locator('summary').click();
  await sample.locator('button').first().click();
  await sample.locator('button').first().click();
  await sample.getByText('Customize this task').click();
  if(react){
   await page.getByRole('button',{name:'Add task',exact:true}).click();
   await page.getByRole('link',{name:'Return to download'}).click();
  }
  const review=page.locator('#review19');
  await review.locator('summary').first().click();
  await review.getByLabel('Document in ZIP').waitFor();
  const [zip]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download project ZIP',exact:true}).click()]);
  const archive=unzipSync(await readFile(await zip.path()));
  for(const doc of ['PROJECT.md','AGENTS.md','FIRST_PROMPT.md','NEXT_TASK.md','TASKS.md','CONTEXT_INDEX.json']){
   await review.getByLabel('Document in ZIP').selectOption(doc);
   assert.equal(await review.locator('pre[data-document]').textContent(),strFromU8(archive[doc]),id+' '+doc);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
 }
 assert.deepEqual(errors,[]);
});

test('Studio 20 keyboard search, compatible feature preview and handoff budgets',async t=>{
  const origin=await previewOrigin(t);
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:375,height:812}});
  page.setDefaultTimeout(12000);
  await page.goto(origin+'catalog/');
  await page.getByRole('button',{name:'Compact list'}).click();
  await page.locator('[data-compact=true]').waitFor();
  await page.keyboard.press('Control+k');
  const dialog=page.locator('dialog.quick-find');
  await dialog.getByRole('textbox').fill('LabReserve');
  await dialog.getByText('LabReserve').waitFor();
  await page.keyboard.press('Escape');
  await page.goto(origin+'build/?configuration=study-planner-local-calendar');
  const mobile=page.getByRole('button',{name:'Review ZIP download'});
  await mobile.click();
  assert.ok(await page.locator('button.download').evaluate(el=>el===document.activeElement));
  const composer=page.locator('.composer');
  await composer.getByRole('button',{name:/Saved views/}).first().click();
  await composer.getByText('features/saved-views.mjs',{exact:true}).waitFor();
  await composer.getByText('Apply combination').click();
  await page.locator('.export-summary').getByText('study-planner-local-calendar-saved-views.zip').waitFor();
  await composer.getByText('Undo configuration change').click();
  await composer.getByText('Confirm replacement').click();
  await page.locator('.export-summary').getByText('study-planner-local-calendar.zip').waitFor();
  await page.getByText('Review AI task',{exact:true}).click();
  const review=page.locator('#review19');
  await review.getByLabel('Document in ZIP').selectOption('ACCEPTANCE_CRITERIA.md');
  await review.getByText(/estimated input tokens/).first().waitFor();
  await review.getByLabel('Message contents').selectOption('4');
  await review.getByLabel('Input token budget').selectOption('500');
  await review.getByText(/Over budget/).waitFor();
  const button=review.getByText('Download context ZIP',{exact:true});
  assert.ok(await button.isDisabled());
  await review.getByLabel('Message contents').selectOption('0');
  const pending=page.waitForEvent('download');
  await button.click();
  assert.equal((await pending).suggestedFilename(),'reviewed-context.zip');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});
