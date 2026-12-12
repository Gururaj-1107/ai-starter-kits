import { z } from 'zod';

export const deliveryPath = 'DELIVERY_PLAN.json';
const id = z.string().regex(/^[a-zA-Z0-9-]{1,64}$/);
const outcomes = z.enum(['pending', 'passed', 'failed']);
const taskSchema = z.strictObject({
  id, text: z.string().trim().min(1).max(700), area: z.string().max(100),
  checks: z.array(z.string().trim().min(1).max(300)).max(8),
  prerequisites: z.array(id).max(7), review: z.boolean(),
  outcomes: z.array(outcomes).max(8), notes: z.string().max(600),
});
export const deliverySchema = z.strictObject({
  schemaVersion: z.literal(1), configuration: z.string().regex(/^[a-z][a-z0-9-]{0,100}$/),
  selected: id.nullable(), tasks: z.array(taskSchema).max(8),
}).refine(({ tasks, selected }) => {
  const ids = new Set(tasks.map((task) => task.id));
  return ids.size === tasks.length && (!selected || ids.has(selected))
    && tasks.every((task) => task.checks.length === task.outcomes.length
      && new Set(task.prerequisites).size === task.prerequisites.length
      && task.prerequisites.every((dependency) => ids.has(dependency)))
    && !containsCycle(tasks);
}, { message: 'Check task IDs, acceptance outcomes, and circular prerequisites.' });

function containsCycle(tasks) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const complete = new Set();
  const visiting = new Set();
  function visit(task) {
    if (complete.has(task.id)) return false;
    if (visiting.has(task.id)) return true;
    visiting.add(task.id);
    if (task.prerequisites.some((dependency) => byId.has(dependency) && visit(byId.get(dependency)))) return true;
    visiting.delete(task.id);
    complete.add(task.id);
    return false;
  }
  return tasks.some(visit);
}

export function newDeliveryTask({ text, area = '', checks = [], review = true }, taskId = crypto.randomUUID()) {
  return { id: taskId, text, area, checks, review, prerequisites: [], outcomes: checks.map(() => 'pending'), notes: '' };
}

export function deliveryStatus(tasks) {
  const states = new Map();
  const byId = new Map(tasks.map((task) => [task.id, task]));
  function state(task) {
    if (states.has(task.id)) return states.get(task.id);
    let status = 'ready';
    if (!task.review) status = 'review';
    else if (task.prerequisites.some((dependency) => state(byId.get(dependency)) !== 'verified')) status = 'blocked';
    else if (task.checks.length && task.outcomes.every((outcome) => outcome === 'passed')) status = 'verified';
    states.set(task.id, status);
    return status;
  }
  tasks.forEach(state);
  return states;
}

function reset(task) {
  return { ...task, outcomes: task.checks.map(() => 'pending'), notes: '' };
}

function affected(tasks, id) {
  const invalidated = new Set([id]);
  for (let i = 0; i < tasks.length; i++) for (const task of tasks) {
    if (task.prerequisites.some((dependency) => invalidated.has(dependency))) invalidated.add(task.id);
  }
  return invalidated;
}

export function editDeliveryTask(tasks, id, changes) {
  const original = tasks.find((task) => task.id === id);
  const revised = { ...original, ...changes };
  const definition = ({ text, area, checks, prerequisites, review }) => JSON.stringify([text, area, checks, prerequisites, review]);
  const changed = definition(original) !== definition(revised);
  const updated = tasks.map((task) => task.id === id ? revised : task);
  if (containsCycle(updated)) throw new Error('These prerequisites form a cycle.');
  const wasVerified = deliveryStatus(tasks).get(id) === 'verified';
  const stillPassed = revised.outcomes.every((outcome) => outcome === 'passed');
  if (!changed && (!wasVerified || stillPassed)) return updated;
  const invalidated = affected(updated, id);
  return updated.map((task) => invalidated.has(task.id) && (task.id !== id || changed) ? reset(task) : task);
}

export function removeDeliveryTask(tasks, id) {
  const invalidated = affected(tasks, id);
  return tasks.filter((task) => task.id !== id).map((task) => invalidated.has(task.id)
    ? reset({ ...task, prerequisites: task.prerequisites.filter((dependency) => dependency !== id) }) : task);
}

export function reviewForConfiguration(tasks, areas) {
  return tasks.map((task) => reset({ ...task, review: task.review && areas.has(task.area) }));
}

export function createDelivery(configuration, tasks, selected) {
  return deliverySchema.parse({ schemaVersion: 1, configuration, tasks, selected: selected ?? null });
}

export const deliveryLimit = 96 * 1024;
export function readDelivery(contents, configuration) {
  if (!contents?.length || contents.length > deliveryLimit) throw new Error('Choose a delivery plan smaller than 96 KiB.');
  let parsed;
  try {
    const text = typeof contents === 'string' ? contents : new TextDecoder('utf-8', { fatal: true }).decode(contents);
    parsed = deliverySchema.parse(JSON.parse(text));
  } catch { throw new Error('This delivery plan is invalid or has circular prerequisites.'); }
  if (parsed.configuration !== configuration) throw new Error('This delivery plan belongs to a different configuration.');
  return parsed;
}
