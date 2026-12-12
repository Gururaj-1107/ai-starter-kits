import { z } from 'zod';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

await serve('training-matrix','training-matrix/migrations/001-training.sql',(app,db) => {
  app.get('/api/courses',async (_req,res) => {
    const user=res.locals.user;
    if (user.role==='coordinator') {
      const {rows} = await db.query(`SELECT c.id,c.title,c.instructions,coalesce(json_agg(json_build_object(
        'email',u.email,'completedAt',a.completed_at) ORDER BY u.email) FILTER (WHERE u.id IS NOT NULL),'[]') AS assignments
        FROM training_courses c LEFT JOIN training_assignments a ON c.id=a.course_id
        LEFT JOIN "user" u ON u.id=a.volunteer_id GROUP BY c.id ORDER BY c.title,c.id`);
      return res.json(rows);
    }
    const {rows} = await db.query(`SELECT c.id,c.title,c.instructions,a.completed_at AS "completedAt" FROM training_courses c
      JOIN training_assignments a ON c.id=a.course_id WHERE a.volunteer_id=$1 ORDER BY c.title,c.id`,[user.id]);
    res.json(rows);
  });
  app.post('/api/courses',async (req,res) => {
    requireRole(res.locals.user,'coordinator');
    const {title,instructions}=input(z.strictObject({title:z.string().trim().min(1).max(120),
      instructions:z.string().trim().min(1).max(3000)}),req.body);
    const {rows:[saved]}=await db.query('INSERT INTO training_courses(title,instructions) VALUES($1,$2) RETURNING id',[title,instructions]);
    res.status(201).json(saved);
  });
  app.post('/api/courses/:id/assign',async (req,res) => {
    requireRole(res.locals.user,'coordinator');
    const {volunteer}=input(z.strictObject({volunteer:z.string().trim().min(1).max(150)}),req.body);
    const result=await db.query(`INSERT INTO training_assignments(course_id,volunteer_id)
      SELECT c.id,u.id FROM training_courses c CROSS JOIN "user" u LEFT JOIN staff_roles s ON s.user_id=u.id
      WHERE c.id=$1 AND u.id=$2 AND coalesce(s.role,'volunteer')='volunteer' ON CONFLICT DO NOTHING`,
      [input(z.uuid(),req.params.id),volunteer]);
    if (!result.rowCount) throw new Failure(409,'Choose a registered volunteer who is not already assigned.');
    res.status(201).json({assigned:true});
  });
  app.post('/api/courses/:id/complete',async (req,res) => {
    requireRole(res.locals.user,'volunteer');
    const result=await db.query(`UPDATE training_assignments SET completed_at=now()
      WHERE course_id=$1 AND volunteer_id=$2 AND completed_at IS NULL`,[input(z.uuid(),req.params.id),res.locals.user.id]);
    if (!result.rowCount) throw new Failure(409,'This assignment is unavailable or already complete.');
    res.json({completed:true});
  });
}, {defaultRole:'volunteer',bodyLimit:'24kb'});
