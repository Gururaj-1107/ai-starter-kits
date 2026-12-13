import { z } from 'zod';

const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const descriptor = { schemaVersion: z.literal(1), id, version };
const text = z.string().min(1);
export const slots = ['frontend', 'backend', 'database', 'auth', 'chatbot', 'deployment'];
const ref = z.string().regex(/^[a-z][a-z0-9-]*@\d+\.\d+\.\d+$/);
export function isSafeProjectPath(path) {
  return path.split('/').every((part) => /^[a-z0-9._-]+$/i.test(part) && !part.endsWith('.')
    && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)
    && !/^(\.git|node_modules|data|dist|\.verify|\.npmrc|\.netrc|\.ssh)$/i.test(part)
    && !/\.(pem|key|p12|pfx|sqlite|sqlite3)$/i.test(part)
    && (!/^\.env/i.test(part) || part === '.env.example'));
}
const relativePath = text.refine(isSafeProjectPath);
const fileMapping = z.strictObject({ source: relativePath, output: relativePath });

export const moduleManifest = z.strictObject({
  ...descriptor,
  slot: z.enum(slots),
  provides: z.array(id),
  requires: z.array(id).default([]),
  conflicts: z.array(id).default([]),
  files: z.array(fileMapping).default([]),
  environment: z.array(z.strictObject({
    key: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    scope: z.enum(['server', 'client']),
    required: z.boolean(),
    description: text,
    placeholder: z.string().optional(),
    default: z.string().optional(),
    secret: z.boolean().default(false),
  }).refine((entry) => !entry.secret || (entry.scope === 'server' && entry.default === undefined), {
    message: 'Secret environment keys must be server-only and cannot have defaults.',
  })).default([]),
  verify: z.array(text).default([]),
  provenance: z.strictObject({ source: text, license: text }),
});

export const templateManifest = z.strictObject({
  ...descriptor,
  name: text,
  description: text,
  stack: id,
  discovery: z.strictObject({
    genre: z.enum(['AI Tools', 'Education', 'Data & Reporting', 'Commerce', 'Operations', 'Team Tools', 'Events & Community']),
    audiences: z.array(z.enum(['Students', 'Hackathons', 'Independent Developers', 'Small Teams'])).min(1)
      .refine((values) => new Set(values).size === values.length),
  }).optional(),
  presentation: z.strictObject({ screenshot: relativePath, alt: text, demo: text }).optional(),
  files: z.array(fileMapping).default([]),
  capabilities: z.array(id),
  keywords: z.array(text),
  defaultConfiguration: id,
  configurations: z.array(z.strictObject({
    id,
    features: z.array(ref).default([]),
    modules: z.record(z.enum(slots), ref),
    lockfile: relativePath.optional(),
    files: z.array(fileMapping).default([]),
  })).min(1),
  context: z.record(id, z.strictObject({ sources: z.array(relativePath), tests: z.array(relativePath) })),
});

export const featureManifest=z.strictObject({
  ...descriptor, label:text, provides:z.array(id).min(1), requires:z.array(id), conflicts:z.array(id),
  compatible:z.array(ref).min(1), files:z.array(fileMapping), route:z.string().regex(/^\/api\/features\/[a-z-]+$/),
  migrations:z.array(relativePath), component:relativePath, tests:z.array(relativePath).min(1), license:z.literal('MIT')
});
export const catalogManifest = z.strictObject({
  features:z.array(featureManifest).default([]),
  modules: z.array(moduleManifest),
  templates: z.array(templateManifest),
});
