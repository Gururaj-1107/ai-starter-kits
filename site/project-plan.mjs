import { workingFeatures } from '../catalog/handoff.mjs';
import { projectSetup } from './project-setup.mjs';

export const projectPlanPath = 'PROJECT_PLAN.md';
const decoder = new TextDecoder('utf-8', { fatal: true });
const line = (value, limit) => String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, limit);
const escapeText = (value, limit) => line(value, limit).replace(/[\\`*_\[\]<>|]/g, '\\$&');
const unescapeText = (value) => value.replace(/\\([\\`*_\[\]<>|])/g, '$1');

export function createProjectPlan(resolved, name, tasks, taskIndex, completedSetup = new Set(), verifiedTasks = new Set()) {
  const title = escapeText(name, 80) || resolved.template.name;
  const { steps, workflow, seedCommand } = projectSetup(resolved);
  const checklist = steps.flatMap(({ id, label, commands }) => [
    `- [${completedSetup.has(id) ? 'x' : ' '}] ${label}`,
    ...(commands?.length ? ['', '```sh', ...commands, '```', ''] : []),
    ...(id === 'start' && workflow && seedCommand ? ['', 'Optional sample data command after startup:', '', '```sh', seedCommand, '```', ''] : []),
  ]);
  const task = tasks[taskIndex];
  const remaining = tasks.map(({ text, id }, index) => `- [${verifiedTasks.has(id) ? 'x' : ' '}] ${escapeText(text, 700)}${index === taskIndex ? ' <!-- next -->' : ''}`);
  const checks = task?.checks?.length ? task.checks.map((value) => `- [ ] ${escapeText(value, 300)}`) : [];
  return [`# ${title}`, '', `Starter configuration: \`${resolved.configuration.id}\`.`, '',
    '## Setup checklist', '', ...checklist, '',
    '## Included in this starter', '', ...workingFeatures(resolved).map((feature) => `- ${feature}`), '',
    '## Remaining tasks', '', ...(remaining.length ? remaining : ['No implementation task has been reviewed yet.']), '',
    '## Acceptance checks for the selected task', '', ...checks,
    '- [ ] Run through the selected behavior using sample data.', '- [ ] Re-run the verification command from the setup checklist.', '',
    ...(task ? [`Use \`prompts/task-${taskIndex + 1}.md\` with \`AGENTS.md\` to start the selected task.`, ''] : []),
  ].join('\n');
}

export function readProjectPlan(contents) {
  if (!contents?.length || contents.length > 32 * 1024) return null;
  try {
    const text = (typeof contents === 'string' ? contents : decoder.decode(contents)).replaceAll('\r\n', '\n');
    const items = (heading) => {
      const section = text.split(/^## /m).find((part) => part.startsWith(`${heading}\n`)) ?? '';
      return [...section.matchAll(/^- \[([ xX])\] (.+?)( <!-- next -->)?$/gm)]
        .map(([, marker, label, marked]) => ({ text: line(unescapeText(label), 700), completed: marker !== ' ', marked: Boolean(marked) }))
        .filter((item) => item.text);
    };
    const setup = items('Setup checklist');
    const tasks = items('Remaining tasks');
    const pending = [...new Set(tasks.filter(({ completed }) => !completed).map(({ text: task }) => task))];
    const next = tasks.find(({ marked, completed }) => marked && !completed)?.text ?? pending[0] ?? '';
    const checks = items('Acceptance checks for the selected task').map(({ text }) => text)
      .filter((entry) => entry !== 'Run through the selected behavior using sample data.'
        && entry !== 'Re-run the verification command from the setup checklist.').slice(0, 8);
    return { text, setup, tasks, pending, next, checkedTask: tasks.find(({ marked }) => marked)?.text, checks };
  } catch {
    return null;
  }
}
