import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const identifier = z.uuid();
const assignment = z.strictObject({ title: z.string().trim().min(1).max(100), instructions: z.string().trim().min(1).max(1200) });
const submission = z.strictObject({ response: z.string().trim().min(1).max(1200) });
const review = z.strictObject({ feedback: z.string().trim().min(1).max(1200) });

await serve('assignments', new URL('./migrations/001-assignments.sql', import.meta.url), (app, pool) => {
  app.get('/api/assignments', async (_req, res) => {
    const { rows } = await pool.query('SELECT id, title, instructions FROM assignments ORDER BY created_at DESC, id');
    res.json(rows);
  });

  app.post('/api/assignments', async (req, res) => {
    requireRole(res.locals.user, 'reviewer');
    const { title, instructions } = input(assignment, req.body);
    const { rows: [created] } = await pool.query(`INSERT INTO assignments (title, instructions)
      VALUES ($1, $2) RETURNING id, title, instructions`, [title, instructions]);
    res.status(201).json(created);
  });

  app.get('/api/submissions', async (_req, res) => {
    const user = res.locals.user;
    const { rows } = await pool.query(`SELECT s.id, s.assignment_id AS "assignmentId", a.title, s.response, s.feedback
      FROM submissions s JOIN assignments a ON a.id = s.assignment_id
      WHERE $1 = 'reviewer' OR s.student_id = $2 ORDER BY s.submitted_at DESC, s.id`, [user.role, user.id]);
    res.json(rows);
  });

  app.post('/api/assignments/:id/submissions', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'student');
    const id = input(identifier, req.params.id);
    const { response } = input(submission, req.body);
    const { rows: [created] } = await pool.query(`INSERT INTO submissions (assignment_id, student_id, response)
      SELECT id, $2, $3 FROM assignments WHERE id = $1 RETURNING id`, [id, user.id, response]);
    if (!created) throw new Failure(404, 'Assignment not found.');
    res.status(201).json(created);
  });

  app.post('/api/submissions/:id/review', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'reviewer');
    const id = input(identifier, req.params.id);
    const { feedback } = input(review, req.body);
    const { rows: [updated] } = await pool.query(`UPDATE submissions SET feedback = $2, reviewer_id = $3, reviewed_at = now()
      WHERE id = $1 AND reviewed_at IS NULL RETURNING id, feedback`, [id, feedback, user.id]);
    if (!updated) {
      const { rowCount } = await pool.query('SELECT 1 FROM submissions WHERE id = $1', [id]);
      throw new Failure(rowCount ? 409 : 404, rowCount ? 'This submission already has feedback.' : 'Submission not found.');
    }
    res.json(updated);
  });
});
