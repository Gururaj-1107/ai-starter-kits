import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCatalog, recommend } from '../catalog/engine.mjs';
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
  if (fixture.audience) {
    const [best] = recommend(catalog.templates, brief);
    assert.ok(best.score > 0, id);
    assert.equal(best.template.defaultConfiguration, configuration, id);
    assert.ok(best.template.discovery?.audiences.includes(fixture.audience), id);
  }
  const task = { area: fixture.area, text: fixture.remainingTask, checks: remainingChecks };
  const files = composeProject(catalog, sources, configuration, { tasks: [task] });
  const focused = handoffInput(files);
  const fullFiles = [...files].filter(([path]) => path === 'README.md' || path === 'package.json' || path === 'project.json'
    || path === 'tsconfig.json' || /\.(mjs|tsx|sql|html|css)$/.test(path));
  const full = [focused, '## Full starter context', ...fullFiles.map(([path, contents]) => `### ${path}\n${contents.trimEnd()}`)].join('\n\n');
  const scratch = [scratchPrompt, 'Acceptance checks:', ...[...prebuiltChecks, ...remainingChecks].map((item) => `- ${item}`)].join('\n');
  inputs[id] = { brief, scratch, full, focused };
  const counts = { scratch: inputTokens(scratch), full: inputTokens(full), focused: inputTokens(focused) };
  return { id, configuration, ...(fixture.audience && { audience: fixture.audience }), counts, contextReductionPercent: round(percent(counts)),
    focusedMinusScratch: counts.focused - counts.scratch, prebuiltChecks, remainingChecks };
});
function medianReduction(cases) {
  const sorted = cases.map(({ counts }) => percent(counts)).sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
const median = medianReduction(results);
const audienceCases = results.filter(({ audience }) => audience);
const report = {
  scope: 'Supplied input-text estimates. Agent output, tool traffic, retries, and cost are excluded.',
  method: 'Focused uses the exported agent guide and reviewed delta prompt. Full adds the starter setup, manifest, source, migrations, and verification code. Scratch is a concise prompt for the same outcome and checks.',
  encoding,
  tokenizer: `js-tiktoken@${lock.packages['node_modules/js-tiktoken'].version}`,
  medianContextReductionPercent: round(median),
  audienceCases: { count: audienceCases.length, medianContextReductionPercent: round(medianReduction(audienceCases)) },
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
  assert.ok(audienceCases.length >= 6 && new Set(audienceCases.map(({ audience }) => audience)).size === 4);
  assert.ok(medianReduction(audienceCases) >= 50, 'Audience cases must reduce median supplied input by at least 50%.');
  console.log(`Benchmark verified: ${report.medianContextReductionPercent}% median reduction versus full starter context.`);
} else {
  process.stdout.write(json(report));
}
