import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { createHandoff, reviewContext } from '../catalog/handoff.mjs';
import { createDelivery, deliveryStatus, editDeliveryTask, newDeliveryTask } from './delivery-plan.mjs';
import { createCheckpoint, restoreCheckpoint } from './resume-review.mjs';
import { createResumeHandoff } from './resume-handoff.mjs';
import { encoding, handoffInput, inputTokens } from './tokenizer.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const catalog = createCatalog(JSON.parse(read('../catalog/catalog.json')));
const cases = [
  ['ui', 'recipe-scaling-local', 'recipe-scaling', 'Show a decimal estimate beside exact scaled quantities.',
    'When 1.5 cups for four servings scales to three servings, the exact 9/8 and the estimate 1.13 both appear.'],
  ['workflow', 'public-changelog-local', 'release-notes', 'Add a release status filter to the draft editor.',
    'Selecting Draft hides published entries in the editor without changing the public feed.'],
  ['permissions', 'resource-directory-docker-auth', 'directory-moderation', 'Record the reviewer and decision time in a moderator-only audit view.',
    'Anonymous visitors and contributors cannot read moderation records, and a second review cannot overwrite the first.'],
  ['resume', 'training-matrix-docker-auth', 'training-coverage', 'Show the completion date in the coordinator training view.',
    'A completed row shows its own date and volunteers still see only their assigned courses.'],
];

const round = (number) => Math.round(number * 10) / 10;
const inputs = {};
const counts = [];
for (const [scenario, configuration, area, text, check] of cases) {
  const resolved = catalog.resolve(configuration);
  const sources = Object.fromEntries(sourcePaths(catalog, resolved.template.id).map((path) => [path, read(`../${path}`)]));
  const files = composeProject(catalog, sources, configuration);
  const selection = reviewContext(resolved).find(({ id }) => id === area);
  assert.ok(selection.tests.length && selection.tests.every((path) => files.has(path)));
  const selectedPath = selection.sources[0];
  let task = newDeliveryTask({ area, text, checks: [check] }, 'selected');
  if (scenario === 'resume') {
    const first = newDeliveryTask({ area, text:'Confirm each volunteer can open assigned training.', checks:['The assigned course opens.'] }, 'first');
    let tasks = editDeliveryTask([first,task], task.id, { prerequisites:[first.id] });
    assert.equal(deliveryStatus(tasks).get(task.id),'blocked');
    tasks = editDeliveryTask(tasks, first.id, { outcomes:['passed'], notes:'PRIVATE_REVIEW_NOTE' });
    const delivery = createDelivery(configuration, tasks, task.id);
    const reopened = { project:{configuration}, files };
    const checkpoint = await createCheckpoint(reopened,{ task:text,checks:[check],area,budget:4000,delivery },[{path:selectedPath,mode:'excerpt'}]);
    const restored = await restoreCheckpoint(reopened, JSON.stringify(checkpoint));
    const restoredPlan = restored.draft.delivery;
    task = restoredPlan.tasks.find(({id})=>id===restoredPlan.selected);
    assert.equal(deliveryStatus(restoredPlan.tasks).get(task.id),'ready');
    assert.deepEqual(restored.selected,[{path:selectedPath,mode:'excerpt'}]);
  }
  const focused = handoffInput(createResumeHandoff(files, createHandoff(resolved, files.keys(), [task]), [selectedPath]));
  assert.ok(focused.includes(text) && focused.includes(check) && focused.includes('npm test'));
  assert.ok(!focused.includes('PRIVATE_REVIEW_NOTE') && !focused.includes('Confirm each volunteer can open assigned training.'));
  const full = [focused,...[...files].filter(([path])=>/\.(mjs|tsx|ts|sql|html|css|md)$/.test(path) && !path.startsWith('prompts/'))
    .map(([path,contents])=>`### ${path}\n${contents}`)].join('\n\n');
  const estimate = { focused:inputTokens(focused), full:inputTokens(full) };
  assert.ok(estimate.focused <= 4000);
  const reduction = 100 * (1 - estimate.focused / estimate.full);
  counts.push({scenario,configuration,estimate,reduction});
  inputs[scenario] = {focused,full};
}
const sorted = counts.map(({reduction})=>reduction).sort((a,b)=>a-b);
const median = (sorted[1]+sorted[2])/2;
const report = {
  encoding, scope:'Estimated supplied input text only.',
  method:'Both inputs contain the same task and acceptance checks. Full adds the project source, tests, migrations, and documentation.',
  medianReductionPercent:round(median),
  cases:counts.map(({reduction,...rest})=>({...rest,reductionPercent:round(reduction)})),
};
const path = new URL('./public/delivery-benchmark.json',import.meta.url);
const json = (value) => JSON.stringify(value,null,2)+'\n';
if (process.argv.includes('--write')) writeFileSync(path,json(report));
else if (process.argv.includes('--inputs')) process.stdout.write(json(inputs));
else if (process.argv.includes('--check')) {
  assert.equal(counts.length,4);
  assert.ok(median>=50,'Focused delivery input must be at least 50% smaller at the median.');
  assert.deepEqual(JSON.parse(read('./public/delivery-benchmark.json')),report);
  console.log(`Verified four delivery cases with ${round(median)}% median supplied-input reduction.`);
} else process.stdout.write(json(report));
