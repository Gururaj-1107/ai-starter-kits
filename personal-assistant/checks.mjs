import assert from 'node:assert/strict';
import { answerAgenda, parse, briefing } from './planner.ts';
const now = new Date('2026-12-31T12:00:00');
export const sample = parse('Call Sam tomorrow at 3pm !', '2026-12-31', now);
export const bad = { ...sample, time: '25:00' },
  query = { date: sample.date, items: [sample] };
export function check() {
  assert.match(answerAgenda([sample], 'Priorities this week', '2026-12-31', now), /Call Sam/);
  assert.match(answerAgenda([sample], 'Agenda tomorrow', '2026-12-31', now), /Call Sam/);
  assert.doesNotMatch(answerAgenda([sample], 'Any conflicts?', sample.date), /Call Sam/);
  assert.match(answerAgenda([sample, { ...sample, title: 'Tea' }], 'Any conflicts?', sample.date), /Tea/);
  assert.deepEqual(sample, {
    title: 'Call Sam',
    priority: true,
    time: '15:00',
    date: '2027-01-01',
    kind: 'Task',
    done: false,
  });
  assert.match(briefing([sample, { ...sample, title: 'Tea' }]), /share/);
  assert.match(briefing([{ ...sample, done: true }]), /clear/);
  assert.equal(parse('Note: Ideas', '2027-01-01').kind, 'Note');
  assert.equal(parse('Lunch at 12pm', '2027-01-01').time, '12:00');
}
