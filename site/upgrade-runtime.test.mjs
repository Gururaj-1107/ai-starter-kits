import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { availablePort, newSecret, request, waitForTracker } from '../tests/tracker-harness.mjs';
import { verifyOperations } from '../tests/ops-harness.mjs';
import { archiveProject } from './archive.mjs';
import { inspectArchive } from './project-import.mjs';
import { applyUpgrade, compareUpgrade, describeBaseline, reviewProject } from './project-version.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const catalog = createCatalog(JSON.parse(read('../catalog/catalog.json')));
const verifyDirectory = resolve('.verify');

async function pilots(t, configuration) {
  mkdirSync(verifyDirectory, { recursive: true });
  const cwd = mkdtempSync(join(verifyDirectory, 'upgrade-'));
  assert.equal(dirname(cwd), verifyDirectory);
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 4 }));
  const oldFiles = new Map(Object.entries(JSON.parse(read(`./baselines/${configuration}.json`))));
  const sources = Object.fromEntries(sourcePaths(catalog, catalog.resolve(configuration).template.id).map((path) => [path, read(`../${path}`)]));
  const target = await describeBaseline(composeProject(catalog, sources, configuration));
  const imported = inspectArchive(archiveProject(oldFiles));
  const review = await reviewProject(imported, [await describeBaseline(oldFiles)]);
  assert.ok(review.baseline);
  const upgraded = inspectArchive(archiveProject(await applyUpgrade(imported, target, compareUpgrade(review, target), new Map())));
  function extract(files) {
    for (const [path, contents] of files) {
      const filename = join(cwd, path);
      mkdirSync(dirname(filename), { recursive: true });
      writeFileSync(filename, contents);
    }
  }
  return { cwd, oldFiles, upgraded, extract };
}

test('upgraded tracker opens the SQLite database created by the prior starter', async (t) => {
  const { cwd, oldFiles, upgraded, extract } = await pilots(t, 'tracker-local');
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  let child;
  async function stop() {
    if (child?.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  t.after(stop);
  async function start(files) {
    extract(files);
    const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', BETTER_AUTH_URL: origin, DATABASE_PATH: join(cwd, 'tasks.sqlite'), TRACKER_MODE: 'local' };
    child = spawn(process.execPath, ['tracker/server.mjs'], { cwd, env });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null));
  }
  await start(oldFiles);
  const { data: task } = await request(origin, 'tasks', { method: 'POST', body: { title: 'Keep this task after upgrading' }, status: 201 });
  await stop();
  await start(upgraded);
  assert.deepEqual((await request(origin, 'tasks')).data, [task]);
  await request(origin, `tasks/${task.id}`, { method: 'PATCH', body: { completed: true } });
  assert.equal((await request(origin, 'tasks')).data[0].completed, true);
  await stop();
});

test('upgraded Inventory Operations migrates the existing Postgres volume', { timeout: 180_000 }, async (t) => {
  const { cwd, oldFiles, upgraded, extract } = await pilots(t, 'inventory-docker-auth');
  const [port, dbPort] = [await availablePort(), await availablePort()];
  const origin = `http://127.0.0.1:${port}`;
  const password = newSecret();
  const env = { ...process.env, BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: newSecret(),
    APP_HOST_PORT: String(port), PG_HOST_PORT: String(dbPort), POSTGRES_PASSWORD: password };
  const name = `starter-upgrade-${randomBytes(5).toString('hex')}`;
  const docker = (...args) => execFileSync('docker', ['compose', '-p', name, ...args], { cwd, env, encoding: 'utf8' });
  const cleanup = () => docker('down', '--volumes', '--rmi', 'local');
  extract(oldFiles);
  try {
    docker('up', '--build', '--detach', '--wait');
    await waitForTracker(origin);
    const persisted = await verifyOperations('inventory', origin, (role, id) =>
      docker('exec', '-T', 'app', 'node', 'ops/grant-role.mjs', 'inventory', role, id));
    const { data: before } = await request(origin, 'inventory', { cookie: persisted.cookie });
    docker('stop', 'app');
    extract(upgraded);
    docker('up', '--build', '--detach', '--wait');
    await waitForTracker(origin);
    const get = () => request(origin, 'inventory', { cookie: persisted.cookie });
    const { data: after } = await get();
    assert.deepEqual(after.stock, before.stock);
    assert.deepEqual(after.history, before.history);
    assert.equal(after.products[0].reorder_at, null);
    await request(origin, 'products/KIT-01/reorder', { cookie: persisted.cookie, method: 'PATCH', body: { threshold: 2 } });
    assert.deepEqual((await get()).data.lowStock, [{ sku: 'KIT-01', location: 'MAIN', quantity: 1, threshold: 2 }]);
  } finally { cleanup(); }
});

for(const [kind,route] of Object.entries({practice:'desk','hackathon-team':'board',construction:'desk',roadmap:'skills','field-inspection':'workspace','experiment-tracker':'experiments'})){
  test('reopen previous SQLite records in '+kind,async t=>{
    const {cwd,oldFiles,upgraded,extract}=await pilots(t,kind+'-local');
    const port=await availablePort(),origin='http://127.0.0.1:'+port;

    let before;
    for(const files of [oldFiles,upgraded]){
      extract(files);
      const child=spawn(process.execPath,[kind+'/server.mjs'],{cwd,env:{...process.env,PORT:String(port),DATABASE_PATH:join(cwd,'persist.sqlite')}});
      try{
        await waitForTracker(origin,()=>assert.equal(child.exitCode,null));
        if(!before)await request(origin,'demo',{method:'POST'});
        const current=(await request(origin,route)).data;
        if(before)assert.deepEqual(current,before);
        else{assert.ok(Array.isArray(current)?current.length:Object.values(current).some(rows=>rows.length));before=current;}
      }finally{if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}}
    }
  });
}
