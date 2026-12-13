import { z } from 'zod';
import { workspace } from '../ai-workspace/server.mjs';

const item = z.strictObject({
  title: z.string().trim().min(1).max(300),
  kind: z.enum(['Task', 'Note']),
  date: z.iso.date(),
  time: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
  priority: z.boolean(),
  done: z.boolean(),
});
workspace(
  'personal-assistant',
  item,
  z.strictObject({ date: z.iso.date(), items: z.array(item).min(1).max(150) }),
  'Create a concise plan for this day from only these tasks and notes. Respect fixed times, flag overlaps, prioritize urgent work and skip completed tasks. Never execute actions.',
);
