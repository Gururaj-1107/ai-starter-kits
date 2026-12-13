import assert from 'node:assert/strict';
import { analyze, example } from './analysis.ts';
export const sample = example,
  bad = { ...sample, resume: '' },
  query = sample;
export function check() {
  const report = analyze(example);
  assert.ok(report.matched.includes('user research'));
  assert.deepEqual(report.missing, ['analytics', 'css']);
  assert.ok(analyze({ ...sample, resume: sample.resume + ' Analytics CSS' }).score > report.score);
  assert.deepEqual(analyze({ ...sample, job: 'Java', resume: 'JavaScript' }).matched, []);
}
