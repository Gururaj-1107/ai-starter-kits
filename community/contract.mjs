import { technologies } from './stack.mjs';
import { z } from 'zod';
import { qualityReviewSchema } from './quality.mjs';

export const communityCategories = ['Retail', 'Operations', 'People', 'Education', 'Other'];
export const archiveBytes = 16 * 1024 * 1024;
export const screenshotBytes = 2 * 1024 * 1024;
export const screenshotTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const sha256Pattern = /^[0-9a-f]{64}$/;
export const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const manifestSchema = z.strictObject({
  schemaVersion: z.union([z.literal(1),z.literal(2)]),
  slug: z.string().max(64).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/),
  version: z.string().regex(/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/),
  license: z.literal('MIT'),
});

const https = z.string().trim().max(500).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}, 'Use an HTTPS link.');

export const listingSchema = z.strictObject({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(20).max(2000),
  category: z.enum(communityCategories),
  demoUrl: https.optional(),
  sourceUrl: https.refine(value => /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/.test(value) && new URL(value).pathname.split('/').filter(Boolean).length === 2, 'Enter a GitHub repository URL.'),
  stack: z.array(z.enum(technologies)).min(1).max(12),
  guide: z.strictObject({
    setup: z.string().trim().min(1).max(500),
    example: z.string().trim().min(1).max(500),
    test: z.string().trim().min(1).max(300),
    handoff: z.string().trim().min(1).max(500),
  }).optional(),
});

export const submissionSchema = listingSchema.extend({
  manifest: manifestSchema,
  screenshotCount: z.int().min(1).max(3),
  rightsConfirmed: z.literal(true),
}).refine(input => input.manifest.schemaVersion === 1 || Boolean(input.guide));

import {categories} from './review21.mjs';
const issue=z.strictObject({
 category:z.enum(categories), blocking:z.boolean(),path:z.string().trim().max(140),
 description:z.string().trim().min(1).max(350),expected:z.string().trim().min(1).max(350)
});
const evidence={round:z.number().int().nonnegative(),sha256:z.string().regex(sha256Pattern)};
const checklist={...evidence,confirmed:z.array(z.string().uuid()).max(10).optional()};
export const decisionSchema = z.discriminatedUnion('decision', [
  z.strictObject({ decision: z.literal('approve'), ...checklist, verified: z.literal(true), quality: qualityReviewSchema }),
  z.strictObject({ decision: z.literal('score_published'), sha256: z.string().regex(sha256Pattern), verified: z.literal(true), quality: qualityReviewSchema }),
  z.strictObject({ decision: z.literal('reject'), ...evidence, note: z.string().trim().min(1).max(2000) }),
  z.strictObject({ decision: z.literal('request_changes'), ...checklist, issues:z.array(issue).max(10).optional(), note: z.string().trim().min(1).max(2000) }),
]);

export function compareVersions(left, right) {
  const parts = right.split('.').map(Number);
  return left.split('.').map((part, index) => Number(part) - parts[index]).find((difference) => difference !== 0) ?? 0;
}

export function screenshotType(bytes) {
  const starts = (...signature) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
  if (starts(255, 216, 255)) return 'image/jpeg';
  if (starts(82, 73, 70, 70) && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return 'image/webp';
  return null;
}
