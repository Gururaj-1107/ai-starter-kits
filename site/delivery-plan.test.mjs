import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { reviewContext } from '../catalog/handoff.mjs';
import { createDelivery, deliveryPath, deliveryStatus, editDeliveryTask, newDeliveryTask,
  readDelivery, removeDeliveryTask, reviewForConfiguration } from './delivery-plan.mjs';
import { describeBaseline } from './project-version.mjs';
import { createCheckpoint, restoreCheckpoint } from './resume-review.mjs';

const configuration = 'tracker-local';
const task = (id) => newDeliveryTask({ text:`Do ${id}`, area:'task-crud', checks:[`Check ${id}`] }, id);

test('task prerequisites block dependents, reject a cycle and invalidate downstream results after edits', () => {
  let tasks = [task('first'),task('second'),task('third')];
  tasks = editDeliveryTask(tasks,'second',{prerequisites:['first']});
  tasks = editDeliveryTask(tasks,'third',{prerequisites:['second']});
  assert.deepEqual([...deliveryStatus(tasks).values()],['ready','blocked','blocked']);
  assert.throws(()=>editDeliveryTask(tasks,'first',{prerequisites:['third']}),/cycle/);
  tasks = editDeliveryTask(tasks,'first',{outcomes:['passed'],notes:'Self-reported'});
  tasks = editDeliveryTask(tasks,'second',{outcomes:['passed']});
  tasks = editDeliveryTask(tasks,'third',{outcomes:['passed']});
  assert.ok([...deliveryStatus(tasks).values()].every((status)=>status==='verified'));
  assert.equal(deliveryStatus(editDeliveryTask(tasks,'third',{notes:'Updated notes'})).get('third'),'verified');
  const invalidated = editDeliveryTask(tasks,'first',{checks:['Run a new check']});
  assert.deepEqual(invalidated.map(({outcomes})=>outcomes),[['pending'],['pending'],['pending']]);
  const removed = removeDeliveryTask(tasks,'first');
  assert.deepEqual(removed[0].prerequisites,[]);
  assert.equal(deliveryStatus(removed).get('third'),'blocked');
  assert.ok(reviewForConfiguration(tasks,new Set()).every(({review,outcomes})=>!review && outcomes[0]==='pending'));
  assert.equal(deliveryStatus([{...task('empty'),checks:[],outcomes:[]}]).get('empty'),'ready');
});

test('delivery files and v2 checkpoints round-trip while v1 checkpoints remain readable', async () => {
  const tasks = [task('first'),task('second')];
  const delivery = createDelivery(configuration,tasks,'second');
  assert.deepEqual(readDelivery(JSON.stringify(delivery),configuration),delivery);
  assert.throws(()=>readDelivery(JSON.stringify(delivery),'different-local'),/different configuration/);
  const cycle = {...delivery,tasks:[
    {...tasks[0],prerequisites:['second']},{...tasks[1],prerequisites:['first']},
  ]};
  assert.throws(()=>readDelivery(JSON.stringify(cycle),configuration),/invalid|circular/);
  const project = {configuration,template:'tracker@0.1.0',schemaVersion:1};
  const files = new Map([['project.json',JSON.stringify(project)],['client.ts','export const value = 1;']]);
  const baseline = await describeBaseline(files);
  files.set(deliveryPath,JSON.stringify(delivery));
  assert.equal((await describeBaseline(files)).baselineId,baseline.baselineId);
  const opened = {project,baseline,files};
  const draft = {task:tasks[1].text,checks:tasks[1].checks,area:tasks[1].area,budget:4000};
  const selected = [{path:'client.ts',mode:'excerpt'}];
  const current = await createCheckpoint(opened,{...draft,delivery},selected);
  assert.equal(current.schemaVersion,2);
  assert.equal((await restoreCheckpoint(opened,JSON.stringify(current))).draft.delivery.selected,'second');
  files.set('client.ts','export const value = 2;');
  assert.equal((await restoreCheckpoint(opened,JSON.stringify(current))).stale[0].reason,'File changed');
  const legacy = await createCheckpoint(opened,draft,[]);
  assert.equal((await restoreCheckpoint(opened,JSON.stringify(legacy))).draft.schemaVersion,1);
});

test('every listed starter test is present in its clean export', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const catalog = createCatalog(JSON.parse(read('../catalog/catalog.json')));
  const sources = Object.fromEntries(sourcePaths(catalog).map((path)=>[path,read(`../${path}`)]));
  const configurations = catalog.templates.flatMap(({configurations})=>configurations);
  assert.ok(configurations.length >= catalog.templates.length && catalog.templates.length > 0);
  assert.equal(new Set(configurations.map(c=>c.id)).size,configurations.length);
  for (const {id} of configurations) {
    const files = composeProject(catalog,sources,id);
    for (const area of reviewContext(catalog.resolve(id))) {
      for (const path of area.tests) assert.ok(files.has(path),`${id} lacks published evidence ${path}`);
    }
  }
});
