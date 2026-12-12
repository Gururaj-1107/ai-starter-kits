import { z } from 'zod';

export const qualityRubric = [
  { id: 'functionality', label: 'Functionality', weight: 15, guidance: 'Completeness, correctness, and working workflows' },
  { id: 'ui', label: 'UI Design', weight: 10, guidance: 'Typography, colour, consistency, layout, and visual appeal' },
  { id: 'ux', label: 'User Experience', weight: 10, guidance: 'Navigation, clarity, and ease of completing workflows' },
  { id: 'code', label: 'Code Quality', weight: 10, guidance: 'Readability, modularity, conventions, and reuse' },
  { id: 'performance', label: 'Performance', weight: 10, guidance: 'Load time, response time, and resource use' },
  { id: 'security', label: 'Security', weight: 10, guidance: 'Appropriate access controls, data protection, and known weaknesses' },
  { id: 'architecture', label: 'Architecture', weight: 8, guidance: 'System design, separation of concerns, and technology choices' },
  { id: 'reliability', label: 'Reliability', weight: 7, guidance: 'Error handling, stability, and edge cases' },
  { id: 'scalability', label: 'Scalability', weight: 5, guidance: 'Behavior under increasing users and data within the intended deployment' },
  { id: 'responsiveness', label: 'Responsiveness', weight: 4, guidance: 'Phone, tablet, and desktop usability' },
  { id: 'accessibility', label: 'Accessibility', weight: 3, guidance: 'Contrast, keyboard navigation, and screen-reader support' },
  { id: 'innovation', label: 'Innovation', weight: 3, guidance: 'Originality and practical value to the intended audience' },
  { id: 'testing', label: 'Testing', weight: 3, guidance: 'Unit, integration, and end-to-end checks for important behavior' },
  { id: 'documentation', label: 'Documentation', weight: 2, guidance: 'README, setup, and API documentation where relevant' },
];

export const evidenceNoteLength = 220;
const factorSchema = z.strictObject({
  rating: z.int().min(0).max(5),
  note: z.string().trim().min(1).max(evidenceNoteLength),
});

export const qualityRatingsSchema = z.strictObject({
  rubricVersion: z.literal(1),
  factors: z.strictObject(Object.fromEntries(qualityRubric.map(({ id }) => [id, factorSchema]))),
});

const reviewedDateSchema = z.iso.date();
const configurationSchema = z.string().trim().min(1).max(120);
export const qualityReviewSchema = qualityRatingsSchema.extend({
  testedConfiguration: configurationSchema,
});
export const qualityRecordSchema = qualityReviewSchema.extend({
  reviewedOn: reviewedDateSchema,
});

export function qualityScore(record) {
  if (!record) return null;
  const tenths = qualityRubric.reduce((sum, { id, weight }) => sum + 2 * weight * record.factors[id].rating, 0);
  return { total: tenths / 10, rubricVersion: record.rubricVersion, reviewedOn: record.reviewedOn };
}

export function qualityReport(record) {
  const summary = qualityScore(record);
  return summary && {
    ...summary,
    testedConfiguration: record.testedConfiguration,
    factors: qualityRubric.map(({ id, label, weight }) => ({
      id, label, weight, ...record.factors[id], points: 2 * weight * record.factors[id].rating / 10,
    })),
  };
}
