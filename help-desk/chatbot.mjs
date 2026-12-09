import { z } from 'zod';

const questionInput = z.strictObject({ question: z.string().trim().min(1).max(280) });

export function createAnswerHandler(index, words) {
  return (request, response) => {
    const input = questionInput.safeParse(request.body);
    if (!input.success) return response.status(400).json({ error: 'Enter a question of up to 280 characters.' });
    const terms = [...new Set(words(input.data.question))];
    const ranked = index.map(({ article, title, body }) => ({
      article,
      score: terms.reduce((total, term) => total + (title.has(term) ? 3 : body.has(term) ? 1 : 0), 0),
    })).sort((left, right) => right.score - left.score);
    const best = ranked[0];
    response.json(best?.score ? { answer: best.article.body, matched: true }
      : { answer: 'No bundled article matches this question. Try browsing the articles.', matched: false });
  };
}
