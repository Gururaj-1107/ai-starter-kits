import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { createHandoff } from '../catalog/handoff.mjs';
import { applyUpgrade, compareUpgrade, describeBaseline, reviewProject, stampProject } from './project-version.mjs';
import { createResumeHandoff } from './resume-handoff.mjs';
import { encoding, handoffInput, inputTokens } from './tokenizer.mjs';
import { changePreview, createCheckpoint, restoreCheckpoint } from './resume-review.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const catalog = createCatalog(JSON.parse(read('../catalog/catalog.json')));
const fixtures = [
  ['tracker-empty-filter', 'tracker-local', 'resume', 'Show an explanation when the selected task filter has no matches.', 'With other tasks present, the empty message identifies the active filter.'],
  ['tracker-completion-count', 'tracker-local', 'resume', 'Show open and completed counts next to the task filters.', 'Counts update after a task changes status.'],
  ['tracker-upgrade-keyboard', 'tracker-local', 'upgrade', 'Keep keyboard focus on the task filter when a task list refreshes.', 'The selected filter and focus survive a refresh.'],
  ['inventory-reorder-csv', 'inventory-docker-auth', 'resume', 'Export below-threshold rows as CSV with SKU, location, quantity, and threshold.', 'Exported rows reflect the current filtered results.'],
  ['inventory-reorder-empty', 'inventory-docker-auth', 'upgrade', 'Distinguish unconfigured thresholds from configured thresholds with sufficient stock.', 'The two inventory states have separate labels.'],
  ['inventory-reorder-summary', 'inventory-docker-auth', 'upgrade', 'Show the count of below-threshold products grouped by location.', 'Each location count updates after a stock movement.'],
];
const continued = [
  ['study-selected-week','study-planner-local','study-scheduling','study-planner/client.tsx','Update the heading to include the selected week.','Moving to the next week updates the heading.','ui'],
  ['csv-filter-and-export','csv-review-local','csv-review','csv-review/server.mjs','Apply the reviewed row search on the screen and keep CSV export unchanged.','Export still includes cleaned rows outside the screen filter.','multi-file'],
  ['tracker-filter-regression','tracker-local','task-crud','tracker/client.tsx','Restore the active filter after editing a task.','Editing a task preserves the current filter.','regression'],
  ['reading-bibliography','reading-library-local','paper-reading','reading-library/client.tsx','Export a bibliography of the current topic.','Every exported record includes the matching title and DOI.','checkpoint'],
];
const inputs = {};
const baselines = new Map();
const results = [];
for (const [id, configuration, mode, text, check] of fixtures) {
  const resolved = catalog.resolve(configuration);
  if (!baselines.has(configuration)) {
    const sources = Object.fromEntries(sourcePaths(catalog, resolved.template.id).map((path) => [path, read(`../${path}`)]));
    const current = await describeBaseline(composeProject(catalog, sources, configuration));
    const previous = await describeBaseline(new Map(Object.entries(JSON.parse(read(`./baselines/${configuration}.json`)))));
    baselines.set(configuration, { current, previous });
  }
  const { current, previous } = baselines.get(configuration);
  const files = await stampProject((mode === 'upgrade' ? previous : current).files);
  files.set('notes.md', 'Keep the existing account boundaries and locally seeded QA data.');
  const opened = await reviewProject(files, [current, previous]);
  assert.ok(opened.baseline);
  const project = mode === 'upgrade' ? await applyUpgrade(files, current, compareUpgrade(opened, current), new Map()) : files;
  assert.ok(project.has('notes.md'));
  const task = [{ area: configuration.startsWith('tracker') ? 'task-crud' : 'stock-ledger', text, checks: [check] }];
  const handoff = createResumeHandoff(project, createHandoff(resolved, project.keys(), task), ['notes.md']);
  const focused = handoffInput(handoff);
  const context = [...project].filter(([path]) => /\.(mjs|tsx|sql|html|css|md)$/.test(path) && !handoff.has(path));
  const full = [focused, ...context.map(([path, source]) => `### ${path}\n${source}`)].join('\n\n');
  inputs[id] = { mode, configuration, focused, full };
  const counts = { focused: inputTokens(focused), full: inputTokens(full) };
  results.push({ id, mode, configuration, counts, reduction: 100 * (1 - counts.focused / counts.full) });
}

for (const [id, configuration, area, path, text, check, scenario] of continued) {
  const resolved = catalog.resolve(configuration);
  const sources = Object.fromEntries(sourcePaths(catalog, resolved.template.id).map((path) => [path, read(`../${path}`)]));
  const base = await describeBaseline(composeProject(catalog, sources, configuration));
  const files = await stampProject(base.files);
  files.set(path, `// Reviewed local change for ${scenario}\n${files.get(path)}`);
  const opened = { ...await reviewProject(files, [base]), files, checklist: { setup: [{ text: 'Start the project', completed: true }] } };
  let selections = [{ path, mode: 'diff' }];
  if (scenario === 'multi-file') selections.push({ path: 'csv-review/client.tsx', mode: 'excerpt' });
  if (scenario === 'checkpoint') {
    const checkpoint = await createCheckpoint(opened, { task: text, checks: [check], area, budget: 4000 }, selections);
    const restored = await restoreCheckpoint(opened, JSON.stringify(checkpoint));
    assert.deepEqual(restored.stale, []);
    assert.deepEqual(restored.selected, selections);
    assert.equal(restored.draft.setup[0].completed, true);
    selections = restored.selected;
  }
  const difference = changePreview(base.files.get(path), files.get(path));
  assert.ok(difference?.includes('Reviewed local change'));
  const handoff = createResumeHandoff(files, createHandoff(resolved, files.keys(), [{ area, text, checks: [check] }]),
    selections.map(({ path }) => path), new Map([[path, difference]]));
  const focused = handoffInput(handoff);
  const full = [focused, ...[...files].filter(([path]) => /\.(mjs|tsx|sql|html|css|md)$/.test(path))
    .map(([path, contents]) => `### ${path}\n${contents}`)].join('\n\n');
  assert.ok(focused.includes(text) && focused.includes(check) && full.includes(text) && full.includes(check));
  const counts = { focused: inputTokens(focused), full: inputTokens(full) };
  inputs[id] = { mode: 'resume', scenario, configuration, focused, full };
  results.push({ id, mode: 'resume', scenario, configuration, counts, reduction: 100 * (1 - counts.focused / counts.full) });
}

const reductions = results.map(({ reduction }) => reduction).sort((a, b) => a - b);
const median = (reductions[Math.floor((reductions.length - 1) / 2)] + reductions[Math.floor(reductions.length / 2)]) / 2;
const newCases = results.filter(({ scenario }) => scenario).map(({ reduction }) => reduction).sort((a, b) => a - b);
const continuedMedian = (newCases[1] + newCases[2]) / 2;
const round = (number) => Math.round(number * 10) / 10;
const report = { encoding, scope: 'Supplied input text only. Agent output, tool calls, retries, and cost are excluded.',
  method: 'Full context contains the same reviewed task and focused input plus project source, migrations, tests, and documentation.',
  medianReductionPercent: round(median), continuedProjectMedianPercent: round(continuedMedian),
  results: results.map(({ reduction, ...result }) => ({ ...result, reductionPercent: round(reduction) })) };
const output = new URL('./public/resume-benchmark.json', import.meta.url);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
if (process.argv.includes('--write')) writeFileSync(output, json(report));
else if (process.argv.includes('--inputs')) process.stdout.write(json(inputs));
else if (process.argv.includes('--check')) {
  assert.equal(results.length, 10);
  assert.ok(median >= 50, 'Resume and upgrade handoff input must be at least 50% smaller at the median.');
  assert.ok(continuedMedian >= 50, 'Continued-project handoff input must be at least 50% smaller at the median.');
  assert.deepEqual(report, JSON.parse(read('./public/resume-benchmark.json')));
  console.log(`Verified 10 resume and upgrade fixtures. Four continued-project fixtures: ${round(continuedMedian)}% median supplied-input reduction.`);
} else process.stdout.write(json(report));
