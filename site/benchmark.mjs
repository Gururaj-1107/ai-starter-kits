import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { encoding, handoffInput, inputTokens } from './tokenizer.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const catalog = createCatalog(JSON.parse(read('../catalog/catalog.json')));
const sources = Object.fromEntries(sourcePaths(catalog).map((path) => [path, read(`../${path}`)]));
const { fixtures } = JSON.parse(read('../tests/benchmark-fixtures.json'));
const lock = JSON.parse(read('./package-lock.json'));
const inputs = {};
const percent = ({ full, focused }) => 100 * (full - focused) / full;
const round = (value) => Math.round(value * 10) / 10;
const results = fixtures.map((fixture) => {
  const { id, configuration, brief, scratchPrompt, prebuiltChecks, remainingChecks } = fixture;
  const task = { area: fixture.area, text: fixture.remainingTask, checks: remainingChecks };
  const files = composeProject(catalog, sources, configuration, { tasks: [task] });
  const focused = handoffInput(files);
  const fullFiles = [...files].filter(([path]) => path === 'README.md' || path === 'package.json' || path === 'project.json'
    || path === 'tsconfig.json' || /\.(mjs|tsx|sql|html|css)$/.test(path));
  const full = [focused, '## Full starter context', ...fullFiles.map(([path, contents]) => `### ${path}\n${contents.trimEnd()}`)].join('\n\n');
  const scratch = [scratchPrompt, 'Acceptance checks:', ...[...prebuiltChecks, ...remainingChecks].map((item) => `- ${item}`)].join('\n');
  inputs[id] = { brief, scratch, full, focused };
  const counts = { scratch: inputTokens(scratch), full: inputTokens(full), focused: inputTokens(focused) };
  return { id, configuration, counts, contextReductionPercent: round(percent(counts)),
    focusedMinusScratch: counts.focused - counts.scratch, prebuiltChecks, remainingChecks };
});
const sorted = results.map(({ counts }) => percent(counts)).sort((a, b) => a - b);
const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
const report = {
  scope: 'Supplied input-text estimates. Agent output, tool traffic, retries, and cost are excluded.',
  method: 'Focused uses the exported agent guide and reviewed delta prompt. Full adds the starter setup, manifest, source, migrations, and verification code. Scratch is a concise prompt for the same outcome and checks.',
  encoding,
  tokenizer: `js-tiktoken@${lock.packages['node_modules/js-tiktoken'].version}`,
  medianContextReductionPercent: round(median),
  results,
};
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const path = new URL('./public/benchmark-results.json', import.meta.url);
if (process.argv.includes('--inputs')) {
  process.stdout.write(json(inputs));
} else if (process.argv.includes('--write')) {
  mkdirSync(new URL('./public/', import.meta.url), { recursive: true });
  writeFileSync(path, json(report));
} else if (process.argv.includes('--check')) {
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), report);
  assert.ok(median >= 30, 'Focused handoffs must use at least 30% fewer input tokens than full starter context at the median.');
  console.log(`Benchmark verified: ${report.medianContextReductionPercent}% median reduction versus full starter context.`);
} else {
  process.stdout.write(json(report));
}
