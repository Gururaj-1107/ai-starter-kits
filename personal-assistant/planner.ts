export type Item = {
  title: string;
  date: string;
  time: string;
  kind: 'Task' | 'Note';
  priority: boolean;
  done: boolean;
};
export function day(date = new Date(), offset = 0) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export const asDate = (key: string) => new Date(key + 'T12:00:00');
export const clock = (time: string) =>
  time
    ? new Date('2000-01-01T' + time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : 'Anytime';
export const blank = (date: string): Item => ({
  title: '',
  date,
  time: '',
  kind: 'Task',
  priority: false,
  done: false,
});
export function parse(text: string, selected: string, now = new Date()): Item {
  const item = blank(selected);
  const note = /^note[: ]/i.test(text);
  item.kind = note ? 'Note' : 'Task';
  item.priority = /(!+|\b(high priority|urgent)\b)/i.test(text);
  let title = text
    .replace(/^(?:note|remind me to|add task|task)[: ]+/i, '')
    .replace(/\b(high priority|urgent)\b|!+/gi, '');
  title = title.replace(
    /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
    (word) => {
      const index = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(
        word.toLowerCase(),
      );
      item.date = day(
        now,
        index === -1 ? Number(word.toLowerCase() === 'tomorrow') : (index - now.getDay() + 7) % 7,
      );
      return '';
    },
  );
  title = title.replace(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i, (match, h, m, period) => {
    if (!m && !period && !/^at/i.test(match)) return match;
    if (+h > 23 || +m > 59 || (period && (+h > 12 || +h === 0))) return match;
    const hour = period ? (+h % 12) + (period.toLowerCase() === 'pm' ? 12 : 0) : +h;
    item.time = String(hour).padStart(2, '0') + ':' + (m || '00');
    return '';
  });
  item.title = title.replace(/\s+/g, ' ').trim();
  return item;
}

export function briefing(items: Item[]) {
  const open = items.filter((i) => !i.done && i.kind === 'Task');
  if (!open.length) return 'Your task list is clear. Keep some time free to recharge.';
  const first = open.find((i) => i.priority) ?? open[0];
  const overlap = open.find((i) => i.time && open.some((j) => j !== i && j.time === i.time));
  return (
    'Start with “' +
    first.title +
    '”' +
    (first.time ? ' at ' + clock(first.time) : '') +
    '. ' +
    (overlap
      ? 'Two tasks share the ' + clock(overlap.time) + ' slot. Move one to a different time.'
      : open.length > 1
        ? 'You have ' + (open.length - 1) + ' more to finish.'
        : 'That’s your last task.')
  );
}

export function answerAgenda(items: Item[], question: string, date: string, now = new Date()) {
  const dayKey = /\btomorrow\b/i.test(question) ? day(now, 1) : /\btoday\b/i.test(question) ? day(now) : date;
  const range = /\b(this week|next week)\b/i.test(question);
  const d = asDate(dayKey);
  const start = day(d, (-(d.getDay() + 6) % 7) + (/next week/i.test(question) ? 7 : 0));
  const end = day(asDate(start), 6);
  const pool = items
    .filter((i) => (range ? i.date >= start && i.date <= end : i.date === dayKey))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
  const tasks = pool.filter((i) => !i.done && i.kind === 'Task');
  const label = range ? start + ' – ' + end : dayKey;
  let selection = tasks;
  if (/\b(notes?|ideas?)\b/i.test(question)) selection = pool.filter((i) => i.kind === 'Note');
  else if (/\b(done|completed|finished)\b/i.test(question)) selection = pool.filter((i) => i.done);
  else if (/\b(priority|priorities|important|urgent)\b/i.test(question))
    selection = tasks.filter((i) => i.priority);
  else if (/\b(conflicts?|overlaps?|clashes)\b/i.test(question))
    selection = tasks.filter(
      (i) => i.time && tasks.some((j) => j !== i && i.date === j.date && i.time === j.time),
    );
  else if (/\bnext\b/i.test(question) && !range) {
    const minute = now.toTimeString().slice(0, 5);
    selection = tasks.filter((i) => i.date !== day(now) || !i.time || i.time >= minute).slice(0, 1);
  } else if (!/\b(today|tomorrow|week|schedule|agenda|tasks?|left|open)\b/i.test(question))
    return 'Ask about tasks, priorities, notes or overlapping times. Include “tomorrow” or “this week” to change the date range.';
  return (
    label +
    '\n' +
    (selection.length
      ? selection
          .map((i) => (range ? i.date + ' · ' : '') + (i.time ? clock(i.time) + ' · ' : '') + i.title)
          .join('\n')
      : 'No matching items.')
  );
}
