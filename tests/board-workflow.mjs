import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { availablePort, request, waitForTracker } from './tracker-harness.mjs';

test('local workflow validates input and preserves reviewed data after restart', async (t) => {
  const { template, features } = JSON.parse(await readFile('project.json', 'utf8'));
  const kind = template.split('@')[0];
  const directory = await mkdtemp(join(tmpdir(), 'starter-local-'));
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  let child;
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  t.after(async () => { await stop(); await rm(directory, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, [`${kind}/server.mjs`], {
      env: { ...process.env, PORT: String(port), DATABASE_PATH: join(directory, 'data.sqlite') },
    });
    let errors = '';
    child.stderr.on('data', (data) => { errors += data; });
    await waitForTracker(origin, () => assert.equal(child.exitCode, null, errors));
  }
  await start();
  const post=async(route,body,status=200)=>(await request(origin,route,{method:'POST',body,status})).data;
  await post('groups',{title:'Old',day:'2000-01-01',capacity:1},400);
  const [one,two]=await post('demo',{});
  assert.equal((await post('demo',{})).length,2);
  const row={group:one.id,name:'River'};
  const result=await post('assign',row);
  await post('assign',row,400);
  if(['dispatch','shiftboard'].includes(kind))await post('assign',{...row,group:two.id},400);
  if(kind==='maintainer')await post('ship',{id:one.id},400);
  const item={id:result[0].slots[0].id};
  await post('finish',item);
  await post('finish',item,400);
  if(kind==='exchange')await post('assign',row);
  if(kind==='maintainer'){
    await post('ship',{id:one.id});
    await post('assign',{...row,name:'Next'},400);
  }
  await stop();await start();
  const [saved]=(await request(origin,'board')).data;
  assert.equal(saved.slots[0].closed,1);
  assert.equal(saved.shipped,Number(kind==='maintainer'));
});
