import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const id = z.uuid();
const quiz = z.strictObject({ title: z.string().trim().min(1).max(120),
  questions: z.array(z.strictObject({
    text: z.string().trim().min(1).max(260),
    options: z.tuple([z.string().trim().min(1).max(100), z.string().trim().min(1).max(100), z.string().trim().min(1).max(100)]),
    answer: z.number().int().min(0).max(2),
  })).min(1).max(10) });

await serve('classroom-quiz', 'classroom-quiz/migrations/001-quizzes.sql', (app, db) => {
  app.get('/api/quizzes', async (_req, res) => {
    const { id: user, role } = res.locals.user;
    if (role === 'teacher') {
      const { rows } = await db.query('SELECT id,title,published,questions FROM quizzes WHERE teacher_id=$1 ORDER BY created_at DESC,id', [user]);
      return res.json(rows);
    }
    const { rows } = await db.query(`SELECT q.id,q.title,q.questions,a.score,a.total
      FROM quizzes q LEFT JOIN quiz_attempts a ON q.id=a.quiz_id AND a.learner_id=$1
      WHERE q.published ORDER BY q.created_at DESC,q.id`, [user]);
    res.json(rows.map(({ questions, ...row }) => ({ ...row, questions: questions.map(({ text, options }) => ({ text, options })) })));
  });
  app.post('/api/quizzes', async (req, res) => {
    requireRole(res.locals.user, 'teacher');
    const { title, questions } = input(quiz, req.body);
    if (questions.some(({ options }) => new Set(options).size !== options.length)) throw new Failure(400, 'Use three distinct options for each question.');
    const { rows: [saved] } = await db.query('INSERT INTO quizzes(teacher_id,title,questions) VALUES ($1,$2,$3) RETURNING id',
      [res.locals.user.id, title, JSON.stringify(questions)]);
    res.status(201).json(saved);
  });
  app.post('/api/quizzes/:id/publish', async (req, res) => {
    requireRole(res.locals.user, 'teacher');
    const { rowCount } = await db.query('UPDATE quizzes SET published=true WHERE id=$1 AND teacher_id=$2', [input(id, req.params.id), res.locals.user.id]);
    if (!rowCount) throw new Failure(404, 'Quiz not found.');
    res.json({ published: true });
  });
  app.post('/api/quizzes/:id/attempt', async (req, res) => {
    requireRole(res.locals.user, 'learner');
    const key = input(id, req.params.id);
    const { answers } = input(z.strictObject({ answers: z.array(z.number().int().min(0).max(2)).min(1).max(10) }), req.body);
    const { rows: [item] } = await db.query('SELECT questions FROM quizzes WHERE id=$1 AND published', [key]);
    if (!item) throw new Failure(404, 'Quiz not found.');
    if (answers.length !== item.questions.length) throw new Failure(400, 'Answer every question.');
    const score = item.questions.reduce((sum, { answer }, index) => sum + Number(answer === answers[index]), 0);
    await db.query('INSERT INTO quiz_attempts(quiz_id,learner_id,score,total) VALUES ($1,$2,$3,$4)',
      [key, res.locals.user.id, score, answers.length]);
    res.status(201).json({ score, total: answers.length });
  });
}, { defaultRole: 'learner', bodyLimit: '32kb' });
