import { isSafeProjectPath } from '../catalog/schema.mjs';
import { projectPlanPath } from './project-plan.mjs';
import { deliveryPath } from './delivery-plan.mjs';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const manifest = 'project.json';
const hashPattern = /^[0-9a-f]{64}$/;
export const generatedPath = (path) => path === manifest || ['ACCEPTANCE_CRITERIA.md','START_HERE.md','FIRST_WORKFLOW.md','TROUBLESHOOTING.md','AGENTS.md','CLAUDE.md','.cursor/rules/starter.mdc','.github/copilot-instructions.md',
    'FIRST_PROMPT.md','TASKS.md','PROJECT.md','CONTEXT_INDEX.json','CHANGE_SUMMARY.md','VERIFICATION_REPORT.json','PROJECT_MEMORY.md','DECISIONS.md','NEXT_TASK.md','CONTEXT_MANIFEST.json','BLUEPRINT.json','BLUEPRINT.md','ARCHITECTURE.md','IMPLEMENTATION_PLAN.md'].includes(path) || path === projectPlanPath
  || path === deliveryPath || /^prompts\/task-\d+\.md$/.test(path);

export async function sha256(contents) {
  const bytes = typeof contents === 'string' ? encoder.encode(contents) : contents;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function fileHashes(files) {
  return Object.assign(Object.create(null), Object.fromEntries(await Promise.all([...files].filter(([path]) => !generatedPath(path))
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(async ([path, contents]) => [path, await sha256(contents)]))));
}

export function readProjectManifest(files) {
  const contents = files.get(manifest);
  if (!contents || contents.length > 128 * 1024) throw new Error('The ZIP needs a Starter Kits project.json manifest.');
  const project = JSON.parse(typeof contents === 'string' ? contents : decoder.decode(contents));
  if (![1, 2].includes(project?.schemaVersion) || !/^[a-z][a-z0-9-]{0,100}$/.test(project.configuration ?? '')
    || !/^[a-z][a-z0-9-]*@\d+\.\d+\.\d+$/.test(project.template ?? '')) throw new Error('Unsupported project manifest.');
  if (project.schemaVersion === 2 && (!hashPattern.test(project.baselineId ?? '') || !project.files
    || Array.isArray(project.files) || typeof project.files !== 'object' || Object.entries(project.files).some(([path, hash]) =>
      !isSafeProjectPath(path) || generatedPath(path) || typeof hash !== 'string' || !hashPattern.test(hash)))) {
    throw new Error('Invalid baseline information in project.json.');
  }
  return project;
}

export async function describeBaseline(files) {
  const project = readProjectManifest(files);
  const hashes = await fileHashes(files);
  const baselineId = await sha256(JSON.stringify([project.configuration, project.template, hashes]));
  return { project, hashes, baselineId, files };
}

export async function stampProject(files, baselineFiles = files) {
  const { project, hashes, baselineId } = await describeBaseline(baselineFiles);
  const output = new Map(files);
  output.set(manifest, `${JSON.stringify({ ...project, schemaVersion: 2, baselineId, files: hashes }, null, 2)}\n`);
  return output;
}

export async function reviewProject(files, baselines) {
  const project = readProjectManifest(files);
  const current = await fileHashes(files);
  const candidates = baselines.filter(({ project: entry }) => entry.configuration === project.configuration && entry.template === project.template);
  const baseline = project.schemaVersion === 2
    ? candidates.find(({ baselineId }) => baselineId === project.baselineId)
    : candidates.find(({ files: source, hashes }) => source && Object.entries(hashes).every(([path, hash]) => current[path] === hash));
  if (!baseline) return { project, baseline: null, changes: [], hashes: current };
  const changes = Object.keys({ ...baseline.hashes, ...current }).sort().flatMap((path) => {
    const before = baseline.hashes[path];
    const after = current[path];
    return before === after ? [] : [{ path, status: !before ? 'added' : !after ? 'removed' : 'modified' }];
  });
  return { project, baseline, changes, hashes: current };
}

export function compareUpgrade(review, target) {
  if (!review.baseline || review.project.configuration !== target.project.configuration) throw new Error('This starter baseline cannot be upgraded.');
  const base = review.baseline.hashes;
  const local = review.hashes;
  const upstream = target.hashes;
  const paths = Object.keys({ ...base, ...local, ...upstream }).sort();
  return paths.flatMap((path) => {
    if (base[path] === upstream[path] || local[path] === upstream[path]) return [];
    const key = path.toLowerCase();
    const blockedBy = upstream[path] ? Object.keys(local).filter((existing) => {
      if (path === existing || (base[existing] === local[existing] && !upstream[existing])) return false;
      const candidate = existing.toLowerCase();
      return candidate === key || candidate.startsWith(`${key}/`) || key.startsWith(`${candidate}/`);
    }) : [];
    const status = local[path] === base[path] && blockedBy.length === 0 ? 'apply' : 'conflict';
    return [{ path, status, ...(blockedBy.length && { blockedBy }) }];
  });
}

export async function applyUpgrade(files, target, changes, choices) {
  const output = new Map(files);
  for (const { path, status, blockedBy = [] } of changes) {
    const choice = status === 'apply' ? 'upstream' : choices.get(path);
    if (!['upstream', 'local'].includes(choice)) throw new Error(`Choose how to resolve ${path}.`);
    if (choice === 'upstream') {
      if (blockedBy.some((existing) => choices.get(existing) === 'local')) throw new Error('The selected resolutions overlap. Choose compatible file versions.');
      for (const existing of blockedBy) output.delete(existing);
      if (target.files.has(path)) output.set(path, target.files.get(path));
      else output.delete(path);
    }
  }
  const paths = [...output.keys()].map((path) => path.toLowerCase());
  if (new Set(paths).size !== paths.length || paths.some((path) => paths.some((other) => other.startsWith(`${path}/`)))) {
    throw new Error('The merged archive has overlapping file paths. Keep the original ZIP and resolve the paths before retrying.');
  }
  return stampProject(output, target.files);
}
