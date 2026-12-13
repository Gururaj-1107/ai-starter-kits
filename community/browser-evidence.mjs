import { createRequire } from 'node:module';

const requireSite = createRequire(new URL('../site/package.json', import.meta.url));
const viewports = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const median = (values) => {
  const ordered = [...values].sort((left, right) => left - right);
  return Math.round(ordered[Math.floor(ordered.length / 2)]);
};

export async function collectBrowserEvidence(address, { session } = {}) {
  const url = new URL(address);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password
    || url.search || url.hash) {
    throw new Error('Use an isolated app at http://127.0.0.1 with no credentials, query, or fragment.');
  }
  const { chromium } = requireSite('playwright');
  const { source: axeSource } = requireSite('axe-core');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });

  async function visit(viewport, observe) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    try {
      if (session) {
        const cookies = session.split(';').map((pair) => {
          const equals = pair.indexOf('=');
          return { name: pair.slice(0, equals).trim(), value: pair.slice(equals + 1).trim(), url: url.origin };
        });
        await context.addCookies(cookies);
      }
      await context.route('**/*', (route) => new URL(route.request().url()).origin === url.origin
        ? route.continue() : route.abort());
      await context.routeWebSocket('**/*', (socket) => {
        const websocket = new URL(socket.url());
        if (websocket.protocol === 'ws:' && websocket.host === url.host) socket.connectToServer();
        else socket.close();
      });
      const page = await context.newPage();
      const response = await page.goto(url.href, { waitUntil: 'load', timeout: 15000 });
      if (!response?.ok()) throw new Error(`The isolated app returned HTTP ${response?.status() ?? 'unknown'}.`);
      return await observe(page);
    } finally {
      await context.close();
    }
  }

  try {
    const runs = [];
    for (let sample = 0; sample < 5; sample++) {
      runs.push(await visit(viewports[2], (page) => page.evaluate(() => {
        const timing = performance.getEntriesByType('navigation')[0];
        return { firstByte: timing.responseStart, loaded: timing.loadEventEnd, transfer: timing.transferSize };
      })));
    }
    const layouts = [];
    for (const viewport of viewports) {
      layouts.push(await visit(viewport, async (page) => {
        const settled = await page.waitForLoadState('networkidle', { timeout: 5000 }).then(() => true, () => false);
        const layout = await page.evaluate(() => ({
          title: document.title, horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
        }));
        const tabStops = [];
        for (let tab = 0; tab < 5; tab++) {
          await page.keyboard.press('Tab');
          tabStops.push(await page.evaluate(() => {
            const element = document.activeElement;
            return element?.getAttribute('aria-label') || element?.textContent?.trim().slice(0, 80) || element?.tagName;
          }));
        }
        // DevTools evaluates the installed audit engine without weakening the app's CSP.
        await page.evaluate(axeSource);
        const violations = await page.evaluate(async () => {
          const result = await globalThis.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
          return result.violations.map(({ id, impact, nodes }) => ({ id, impact, affectedElements: nodes.length }));
        });
        return { ...viewport, ...layout, settled, tabStops, violations };
      }));
    }
    return {
      path: url.pathname,
      browser: browser.version(),
      environment: `${process.platform} ${process.arch}`,
      navigation: { samples: runs.length, medianFirstByteMs: median(runs.map(({ firstByte }) => firstByte)),
        medianLoadMs: median(runs.map(({ loaded }) => loaded)), medianDocumentBytes: median(runs.map(({ transfer }) => transfer)) },
      layouts,
    };
  } finally {
    await browser.close();
  }
}
