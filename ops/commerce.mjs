import { z } from 'zod';
import { Failure } from './server.mjs';

export const shortText = z.string().trim().min(1).max(100);
export const skuCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{0,23}$/);
export const price = z.int().min(1).max(1000000);
export const calendarDate = z.iso.date().refine((day) => day >= '1900-01-01');
export const cartLines = z.array(z.strictObject({ sku: skuCode, quantity: z.int().min(1).max(1000) }))
  .min(1).max(20).refine((lines) => new Set(lines.map(({ sku }) => sku)).size === lines.length);

export function cartFingerprint(lines, delivery = null) {
  return JSON.stringify({ lines: [...lines].sort((a, b) => a.sku.localeCompare(b.sku)), delivery });
}

export function confirmRetry(stored, fingerprint) {
  if (stored !== fingerprint) throw new Failure(409, 'This checkout key already belongs to a different purchase.');
}
