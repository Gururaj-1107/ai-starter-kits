import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { createCatalog } from '../catalog/engine.mjs';
import { describeBaseline } from '../site/project-version.mjs';
import { qualityRecordSchema } from './quality.mjs';

export const productRoot = new URL('../', import.meta.url);
const loadJson = async (root, path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

export async function qualityInventory(root = productRoot) {
  const catalog = createCatalog(await loadJson(root, 'catalog/catalog.json'));
  const reviewed = await loadJson(root, 'community/curated.json');
  const starters = await Promise.all(catalog.templates.map(async (template) => {
    const paths = sourcePaths(catalog, template.id);
    const sources = Object.fromEntries(await Promise.all(paths.map(async (path) => [path, await readFile(new URL(path, root), 'utf8')])));
    const files = composeProject(catalog, sources, template.defaultConfiguration);
    const { baselineId } = await describeBaseline(files);
    return { template, baselineId, files };
  }));
  const curated = await Promise.all(reviewed.map(async (release) => {
    const archive = await readFile(new URL(`site/public/community/${release.slug}-${release.version}.zip`, root));
    const sha256 = createHash('sha256').update(archive).digest('hex');
    if (sha256 !== release.sha256) throw new Error(`ZIP checksum mismatch for ${release.slug}@${release.version}.`);
    return { ...release, archive };
  }));
  return { starters, curated };
}

export async function checkQualityCoverage(root = productRoot) {
  const [inventory, cards] = await Promise.all([qualityInventory(root), loadJson(root, 'catalog/quality-scorecards.json')]);
  const gaps = [];
  const remaining = { starters: new Set(Object.keys(cards.starters)), curated: new Set(Object.keys(cards.curated)) };
  for (const { template, baselineId } of inventory.starters) {
    const { id, version, defaultConfiguration } = template;
    const card = cards.starters[id];
    remaining.starters.delete(id);
    if (!card) gaps.push(`Missing scorecard for ${id}@${version}.`);
    else if (card.baselineId !== baselineId || card.version !== version || card.report?.testedConfiguration !== defaultConfiguration) {
      gaps.push(`Stale scorecard for ${id}@${version} (${defaultConfiguration}).`);
    } else if (!qualityRecordSchema.safeParse(card.report).success) gaps.push(`Invalid scorecard for ${id}@${version}.`);
  }
  for (const { slug, version, sha256 } of inventory.curated) {
    const key = `${slug}@${version}`;
    const card = cards.curated[key];
    remaining.curated.delete(key);
    if (!card) gaps.push(`Missing scorecard for ${key}.`);
    else if (card.sha256 !== sha256) gaps.push(`Stale scorecard for ${key}.`);
    else if (!qualityRecordSchema.safeParse(card.report).success) gaps.push(`Invalid scorecard for ${key}.`);
  }
  for (const group of Object.values(remaining)) for (const id of group) gaps.push(`Unexpected scorecard for ${id}.`);
  if (gaps.length) throw new Error(gaps.join('\n'));
  return { starters: inventory.starters.length, curated: inventory.curated.length };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const mode = process.argv[2] ?? '--check';
    if (mode === '--inventory') {
      const { starters, curated } = await qualityInventory();
      console.log(JSON.stringify({
        starters: starters.map(({ template: { id, version, defaultConfiguration }, baselineId }) =>
          ({ id, version, testedConfiguration: defaultConfiguration, baselineId })),
        curated: curated.map(({ slug, version, sha256 }) => ({ slug, version, sha256 })),
      }, null, 2));
    } else if (mode === '--check') {
      const { starters, curated } = await checkQualityCoverage();
      console.log(`Verified ${starters} built-in scorecards and ${curated} repository-reviewed scorecards.`);
    } else {
      throw new Error('Use --inventory or --check.');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
