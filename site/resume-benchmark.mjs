import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { createHandoff } from '../catalog/handoff.mjs';
import { applyUpgrade, compareUpgrade, describeBaseline, reviewProject, stampProject } from './project-version.mjs';
import { createResumeHandoff } from './resume-handoff.mjs';
import { encoding, handoffInput, inputTokens } from './tokenizer.mjs';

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

const reductions = results.map(({ reduction }) => reduction).sort((a, b) => a - b);
const median = (reductions[2] + reductions[3]) / 2;
const round = (number) => Math.round(number * 10) / 10;
const report = { encoding, scope: 'Supplied input text only. Agent output, tool calls, retries, and cost are excluded.',
  method: 'Full context contains the same reviewed task and focused input plus project source, migrations, tests, and documentation.',
  medianReductionPercent: round(median), results: results.map(({ reduction, ...result }) => ({ ...result, reductionPercent: round(reduction) })) };
const output = new URL('./public/resume-benchmark.json', import.meta.url);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
if (process.argv.includes('--write')) writeFileSync(output, json(report));
else if (process.argv.includes('--inputs')) process.stdout.write(json(inputs));
else if (process.argv.includes('--check')) {
  assert.equal(results.length, 6);
  assert.ok(median >= 50, 'Resume and upgrade handoff input must be at least 50% smaller at the median.');
  assert.deepEqual(report, JSON.parse(read('./public/resume-benchmark.json')));
  console.log(`Verified six resume and upgrade fixtures with ${round(median)}% median supplied-input reduction.`);
} else process.stdout.write(json(report));
