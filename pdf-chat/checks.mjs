import assert from 'node:assert/strict';
import { retrieve, extract, sample as book } from './search.ts';
const question = 'How much is the travel grant?';
const sources = retrieve(book.pages, question);
export const query = { question, sources };
export const sample = { ...book, turns: [{ ...query, answer: extract(sources, question) }] };
export const bad = {
  ...book,
  turns: [{ question, answer: 'No', sources: [{ page: 4, text: 'Not in the PDF' }] }],
};
export function check() {
  assert.match(sample.turns[0].answer, /\$2,400.+\[p\. 2\]/);
  assert.equal(sources[0].page, 2);
  assert.equal(retrieve(book.pages, 'quasars').length, 0);
  assert.equal(retrieve(book.pages, 'Summarize this PDF').length, 3);
  assert.equal(retrieve(['x'.repeat(800) + ' glacier'], 'glacier')[0].page, 1);
}
