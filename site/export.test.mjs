import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { isSafeProjectPath } from '../catalog/schema.mjs';
import { availablePort, checkAccountIsolation, newSecret, request, waitForTracker } from '../tests/tracker-harness.mjs';
import { archiveProject } from './archive.mjs';

const raw = JSON.parse(readFileSync('catalog/catalog.json', 'utf8'));
const catalog = createCatalog(raw);
const sources = Object.fromEntries(sourcePaths(catalog).map((path) => [path, readFileSync(path, 'utf8')]));
const configurations = catalog.templates.flatMap(({ configurations }) => configurations);

test('invalid module graphs and output paths fail before an export is offered', () => {
  const broken = structuredClone(raw);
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

for (const configuration of configurations) {
  test(`clean ZIP install and boot: ${configuration.id}`, { timeout: 180_000 }, async (t) => {
    const files = composeProject(catalog, sources, configuration.id);
    const bytes = archiveProject(files);
    assert.deepEqual(bytes, archiveProject(composeProject(catalog, sources, configuration.id)));
    const entries = unzipSync(bytes);
    assert.deepEqual(Object.keys(entries), [...files.keys()]);
    assert.ok(!Object.hasOwn(entries, '.env'));
    assert.equal(JSON.parse(strFromU8(entries['project.json'])).configuration, configuration.id);
    assert.equal(Object.hasOwn(entries, 'tracker/auth.mjs'), configuration.id.endsWith('-auth'));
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

    const port = await availablePort();
    const origin = `http://127.0.0.1:${port}`;
    const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: newSecret(),
      TRACKER_HOST_PORT: String(port), HELP_DESK_HOST_PORT: String(port) };
    for (const key of ['DATABASE_PATH', 'TRACKER_MODE', 'HELP_DESK_CHATBOT']) delete env[key];
    if (files.has('compose.yaml')) {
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
      const tracker = await checkRuntime(configuration, origin);
      const service = tracker ? 'tracker' : 'help-desk';
      const firstContainer = docker('ps', '-q', service).trim();
      assert.ok(firstContainer);
      if (!tracker) {
        docker('exec', '-T', service, 'node', '--input-type=module', '-e',
          'import {DatabaseSync} from "node:sqlite"; const db = new DatabaseSync(process.env.DATABASE_PATH); db.prepare("INSERT INTO articles(title,body) VALUES (?,?)").run("Persistence marker","Volume verification article");');
      }
      docker('down');
      docker('up', '--no-build', '--detach');
      await waitForTracker(origin);
      const secondContainer = docker('ps', '-q', service).trim();
      assert.ok(secondContainer && secondContainer !== firstContainer);
      if (tracker) assert.deepEqual((await request(origin, 'tasks', { cookie: tracker.owner })).data, [tracker.task]);
      else assert.equal((await request(origin, 'articles?q=persistence')).data[0].title, 'Persistence marker');
    } else {
      assert.ok(process.env.npm_execpath, 'Run this test with npm run test:phase2.');
      const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, env, stdio: 'pipe' });
      npm('ci', '--no-fund');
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
      await checkRuntime(configuration, origin);
    }
  });
}
