export type Source = { page: number; text: string };
export type Turn = { question: string; answer: string; sources: Source[] };
export type Book = { name: string; pages: string[]; turns: Turn[] };
export const sample: Book = {
  name: 'Atlas field guide.pdf',
  pages: [
    '01   /   Getting started\n\nThe Atlas fellowship\n\nAn independent research program for early-career designers studying the future of public space.\n\nApplications close on March 18. Teams may include up to four researchers from different disciplines. Each team submits a single proposal with a research question, a timeline and a budget.',
    '02   /   Program details\n\nTravel & funding\n\nEach team receives a travel grant of $2,400 for transport and accommodation. Submit receipts within 14 days of the trip. Meals are outside the grant.\n\nFellows can reserve studio space at the North Campus library during the week. Contact the coordinator for weekend access.',
    '03   /   Sharing your work\n\nFinal exhibition\n\nThe public exhibition opens on September 6 at the Riverside Gallery. Each team presents a poster, a five-minute talk and a short field recording.\n\nAll posters must include image credits. Participants keep ownership of their research.',
  ],
  turns: [],
};
const stop = new Set(
  'a an the to for of and or by in it on as i my we they does is how much many what when where which this any can may you are did be do at with will about me tell document from there who that was have has please pdf'.split(
    ' ',
  ),
);
function tokens(s: string) {
  return (
    s
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
    .filter((t) => !stop.has(t))
    .map((t) => (t.length > 4 ? t.replace(/s$/, '') : t));
}

// BM25 over bounded, page-local passages. Each hit contains verbatim text.
export function retrieve(pages: string[], question: string, previous = ''): Source[] {
  const chunks = pages.flatMap((page, index) =>
    page.split(/\n\s*\n/).flatMap((p) => {
      const parts: Source[] = [];
      for (let start = 0; start < p.length; start += 480) {
        const text = p.slice(start, start + 560).trim();
        if (text) parts.push({ page: index + 1, text });
        if (start + 560 >= p.length) break;
      }
      return parts;
    }),
  );
  if (
    /^(what is (this|the) (pdf|document|file) about|what.s (this|the) (pdf|document|file) about|summari[sz]e|give me (a |an )?(summary|overview)|overview)\b/i.test(
      question,
    )
  ) {
    return pages
      .flatMap((_, i) =>
        chunks
          .filter((c) => c.page === i + 1)
          .sort((a, b) => b.text.length - a.text.length)
          .slice(0, 1),
      )
      .slice(0, 5);
  }
  const terms = [...new Set(tokens(question))].slice(0, 35);
  if (!terms.length) return [];
  const context = new Set(tokens(previous));
  const docs = chunks.map((chunk) => {
    const words = tokens(chunk.text);
    const freq = new Map<string, number>();
    for (const term of words) freq.set(term, (freq.get(term) ?? 0) + 1);
    return { chunk, freq, length: words.length, score: 0 };
  });
  const avg = docs.reduce((sum, d) => sum + d.length, 0) / docs.length || 1;
  for (const term of terms) {
    const hits = docs.filter((d) => d.freq.has(term));
    const idf = Math.log(1 + (docs.length - hits.length + 0.5) / (hits.length + 0.5));
    for (const doc of hits) {
      const f = doc.freq.get(term)!;
      doc.score += (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * doc.length) / avg));
    }
  }
  for (const doc of docs) if (doc.score && [...context].some((w) => doc.freq.has(w))) doc.score *= 1.2;
  const ranked = docs.filter((d) => d.score > 0).sort((a, b) => b.score - a.score);
  return ranked
    .slice(0, 3)
    .filter((d) => d.score >= ranked[0].score * 0.28)
    .map((d) => d.chunk);
}

export function extract(sources: Source[], question: string) {
  if (!sources.length) return 'I couldn’t find evidence in this document. Try using words from the page.';
  const query = new Set(tokens(question));
  return sources
    .map(({ page, text }) => {
      const lines = text.split(/(?<=[.!?])\s+/);
      const relevance = (line: string) => tokens(line).filter((w) => query.has(w)).length;
      const best = lines.sort((a, b) => relevance(b) - relevance(a))[0];
      return best + '  [p. ' + page + ']';
    })
    .join('\n\n');
}
