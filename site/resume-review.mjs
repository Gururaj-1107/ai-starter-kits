import { z } from 'zod';
import { isSafeProjectPath } from '../catalog/schema.mjs';
import { sha256 } from './project-version.mjs';
import { excerptPaths } from './resume-handoff.mjs';
import { deliverySchema } from './delivery-plan.mjs';

const decoder = new TextDecoder('utf-8', { fatal: true });
const text = (value) => typeof value === 'string' ? value : decoder.decode(value);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const path = z.string().max(500).refine(isSafeProjectPath);
const reference = z.strictObject({ path, hash, mode: z.enum(['excerpt', 'diff','function']) });
const fields = {
  configuration: z.string().regex(/^[a-z][a-z0-9-]{0,100}$/).nullable(),
  baseline: hash.nullable(),
  task: z.string().trim().min(1).max(700),
  checks: z.array(z.string().trim().min(1).max(300)).max(8),
  area: z.string().max(100),
  intent:z.enum(['Implement','Debug','Test','Refactor','UI','Database','API','Resume']).optional(),
  budget: z.number().int().min(512).max(32000),
  setup: z.array(z.strictObject({ text: z.string().min(1).max(700), completed: z.boolean() })).max(40),
  selections: z.array(reference).max(3).refine((items) => new Set(items.map(({ path }) => path)).size === items.length),
};
const schema = z.discriminatedUnion('schemaVersion', [
  z.strictObject({ schemaVersion: z.literal(3), ...fields, delivery: deliverySchema.optional(), decisions: z.string().max(1500) }),
  z.strictObject({ schemaVersion: z.literal(1), ...fields }),
  z.strictObject({ schemaVersion: z.literal(2), ...fields, delivery: deliverySchema }),
]);
export const checkpointLimit = 128 * 1024;

export async function catalogBaseline(project) {
  if (project.schemaVersion !== 2) return null;
  const snapshots = await Promise.all([
    import('./baselines/catalog-1c08944.json', { with: { type: 'json' } }),
    import('./baselines/catalog-b34652b.json', { with: { type: 'json' } }),
    import('./baselines/catalog-be09228.json', { with: { type: 'json' } }),
    import('./baselines/catalog-b87175f.json', { with: { type: 'json' } }),
    import('./baselines/catalog-09793de.json', { with: { type: 'json' } }),
    import('./baselines/catalog-444a31c.json', { with: { type: 'json' } }),
    import('./baselines/catalog-e246bda.json', { with: { type: 'json' } }),
    import('./baselines/catalog-3ed0689.json', { with: { type: 'json' } }),
    import('./baselines/catalog-c00fec7.json', { with: { type: 'json' } }),
    import('./baselines/catalog-4e58df9.json', { with: { type: 'json' } }),
    import('./baselines/catalog-ec75754.json', { with: { type: 'json' } }),
    import('./baselines/catalog-e2c0d61.json', { with: { type: 'json' } }),
    import('./baselines/catalog-265451d.json', { with: { type: 'json' } }),
    import('./baselines/catalog-7d86929.json', { with: { type: 'json' } }),
  ]);
  return snapshots.map(item=>item.default).reverse().filter(({ schemaVersion }) => schemaVersion === 1)
    .flatMap(({ entries,revision }) => entries.map(e=>({...e,revision}))).find(({ baselineId }) => baselineId === project.baselineId) ?? null;
}

export function reviewFiles(opened, context) {
  const changes = new Map(opened.changes.map(({ path, status }) => [path, status]));
  const scoped = new Set([...(context?.sources ?? []), ...(context?.tests ?? [])]);
  return excerptPaths(opened.files).map((path) => {
    const reasons = [scoped.has(path) && 'In selected workflow', changes.has(path) && 'Changed since export'].filter(Boolean);
    return { path, reasons };
  }).sort((left, right) => right.reasons.length - left.reasons.length || left.path.localeCompare(right.path));
}

export function changePreview(before, after) {
  if (before === undefined || after === undefined) return null;
  if (before.length > 16 * 1024 || after.length > 16 * 1024) return null;
  let a;
  let b;
  try {
    a = text(before).replaceAll('\r\n', '\n');
    b = text(after).replaceAll('\r\n', '\n');
  } catch { return null; }
  if (a.includes('\0') || b.includes('\0') || a === b) return null;
  const old = a.split('\n');
  const next = b.split('\n');
  if (old.length > 300 || next.length > 300) return null;
  const lengths = Array.from({ length: old.length + 1 }, () => new Uint16Array(next.length + 1));
  for (let i = old.length - 1; i >= 0; i--) for (let j = next.length - 1; j >= 0; j--) {
    lengths[i][j] = old[i] === next[j] ? 1 + lengths[i + 1][j + 1] : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  }
  const lines = [];
  for (let i = 0, j = 0; i < old.length || j < next.length;) {
    if (i < old.length && j < next.length && old[i] === next[j]) lines.push({ line: `  ${old[i++]}`, previous: i, current: ++j, changed: false });
    else if (i < old.length && (j === next.length || lengths[i + 1][j] >= lengths[i][j + 1])) {
      lines.push({ line: `- ${old[i++]}`, previous: i, current: j + 1, changed: true });
    } else lines.push({ line: `+ ${next[j++]}`, previous: i + 1, current: j, changed: true });
  }
  const hunks = [];
  for (let i = 0; i < lines.length;) {
    if (!lines[i].changed) { i++; continue; }
    let end = i + 1;
    while (lines[end]?.changed) end++;
    const start = Math.max(0, i - 1);
    const body = lines.slice(start, end + 1).map(({ line }) => line).join('\n');
    hunks.push(`@@ old line ${lines[start].previous}, new line ${lines[start].current} @@\n${body}`);
    i = end;
    if (hunks.length === 6) break;
  }
  const preview = hunks.join('\n\n');
  return preview.length > 1600 ? `${preview.slice(0, 1580)}\n[Preview truncated]` : preview;
}

export async function createCheckpoint(opened, draft, selections) {
  const files = opened.files;
  const references = await Promise.all(selections.map(async ({ path, mode }) => ({ path, mode, hash: await sha256(files.get(path)) })));
  const configuration = opened.project?.configuration ?? null;
  if (draft.delivery && draft.delivery.configuration !== configuration) throw new Error('This delivery plan belongs to a different configuration.');
  return schema.parse({ schemaVersion: draft.decisions !== undefined ? 3 : draft.delivery ? 2 : 1, configuration,
    baseline: opened.baseline?.baselineId ?? null, ...draft,
    setup: (opened.checklist?.setup ?? []).map(({ text, completed }) => ({ text, completed })), selections: references });
}

export async function restoreCheckpoint(opened, json) {
  if (json.length > checkpointLimit) throw new Error('Choose a checkpoint smaller than 128 KiB.');
  let draft;
  try { draft = schema.parse(JSON.parse(json)); }
  catch { throw new Error('Choose a valid Starter Kits resume checkpoint.'); }
  if (draft.configuration !== (opened.project?.configuration ?? null)) throw new Error('This checkpoint belongs to a different configuration.');
  if (draft.delivery && draft.delivery.configuration !== draft.configuration) throw new Error('The delivery plan does not match this checkpoint.');
  const eligible = new Set(excerptPaths(opened.files));
  const stale = [];
  const selected = [];
  for (const { path, hash, mode } of draft.selections) {
    if (!eligible.has(path)) stale.push({ path, reason: 'Missing or ineligible' });
    else if (await sha256(opened.files.get(path)) !== hash) stale.push({ path, reason: 'File changed' });
    else if (mode === 'diff' && (draft.baseline !== opened.baseline?.baselineId
      || !changePreview(opened.baseline?.files?.get(path), opened.files.get(path)))) stale.push({ path, reason: 'Original diff is unavailable' });
    else selected.push({ path, mode });
  }
  return { draft, stale, selected };
}

export function compareCheckpoints(a,b){
 const changes=[];
 for(const key of ['task','checks','area','budget','intent','decisions','setup','delivery','baseline'])
   if(JSON.stringify(a[key])!==JSON.stringify(b[key]))changes.push('Changed '+key);
 const map=v=>new Map(v.selections.map(s=>[s.path,s]));
 const left=map(a),right=map(b);
 for(const p of new Set([...left.keys(),...right.keys()])){
   if(!left.has(p))changes.push('Added '+p);
   else if(!right.has(p))changes.push('Removed '+p);
   else if(left.get(p).hash!==right.get(p).hash||left.get(p).mode!==right.get(p).mode)changes.push('Changed '+p);
 }
 return changes.length?changes:['Identical checkpoints'];
}
