import { workingFeatures } from '../catalog/handoff.mjs';

export const projectPlanPath = 'PROJECT_PLAN.md';
const decoder = new TextDecoder('utf-8', { fatal: true });
const line = (value, limit) => String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, limit);
const escapeText = (value, limit) => line(value, limit).replace(/[\\`*_\[\]<>|]/g, '\\$&');
const unescapeText = (value) => value.replace(/\\([\\`*_\[\]<>|])/g, '$1');

export function setupCommands(resolved) {
  const { capabilities } = resolved;
  if (capabilities.includes('container-runtime')) return ['docker compose up --build -d'];
  return [...(capabilities.includes('postgres-storage') ? ['docker compose up -d db'] : []),
    'npm ci', 'npm run build', 'npm start'];
}

export function createProjectPlan(resolved, name, tasks, taskIndex) {
  const title = escapeText(name, 80) || resolved.template.name;
  const { capabilities } = resolved;
  const docker = capabilities.includes('container-runtime');
  const prep = docker ? 'Install Docker with Compose.' : 'Install the Node.js version in `.nvmrc`.';
  const environment = capabilities.includes('account-sessions') || capabilities.includes('postgres-storage')
    ? 'Follow README.md to configure the local environment before startup.' : 'Use the local loopback URL shown in README.md.';
  const task = tasks[taskIndex];
  const remaining = tasks.map(({ text }, index) => `- [ ] ${escapeText(text, 700)}${index === taskIndex ? ' <!-- next -->' : ''}`);
  const checks = task?.checks?.length ? task.checks.map((value) => `- [ ] ${escapeText(value, 300)}`) : [];
  const test = docker && capabilities.includes('postgres-storage')
    ? 'Use the local Postgres verification steps in README.md, then run `npm test` on the host.'
    : 'Run `npm test` from the extracted project after building.';
  return [`# ${title}`, '', `Starter configuration: \`${resolved.configuration.id}\`.`, '',
    '## Setup checklist', '', `- [ ] ${prep}`, `- [ ] ${environment}`,
    '- [ ] From the extracted folder, run these commands:', '', '```sh', ...setupCommands(resolved), '```', '',
    '## Included in this starter', '', ...workingFeatures(resolved).map((feature) => `- ${feature}`), '',
    '## Remaining tasks', '', ...(remaining.length ? remaining : ['No implementation task has been reviewed yet.']), '',
    '## Acceptance checks for the selected task', '', ...checks,
    '- [ ] Run through the selected behavior using sample data.', `- [ ] ${test}`, '',
    ...(task ? [`Use \`prompts/task-${taskIndex + 1}.md\` with \`AGENTS.md\` to start the selected task.`, ''] : []),
  ].join('\n');
}

export function readProjectPlan(contents) {
  if (!contents?.length || contents.length > 32 * 1024) return null;
  try {
    const text = (typeof contents === 'string' ? contents : decoder.decode(contents)).replaceAll('\r\n', '\n');
    const section = text.match(/^## Remaining tasks\n\n([\s\S]*?)(?=\n## |(?![\s\S]))/m)?.[1] ?? '';
    const pending = [...section.matchAll(/^- \[ \] (.+?)( <!-- next -->)?$/gm)]
      .map(([, label, marked]) => ({ text: line(unescapeText(label), 700), marked: Boolean(marked) }));
    return { text, next: pending.find(({ marked }) => marked)?.text ?? pending[0]?.text ?? '' };
  } catch {
    return null;
  }
}
