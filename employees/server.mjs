import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { calendarDate, shortText } from '../ops/commerce.mjs';
import { Failure, input, requireRole, serve } from '../ops/server.mjs';

const accountId = z.string().min(1).max(128);
const staff = z.strictObject({ accountId, department: shortText, title: shortText, managerId: accountId.nullable(),
  startsOn: calendarDate, allowance: z.int().min(0).max(260) });
const leaveDates = z.strictObject({ startsOn: calendarDate, endsOn: calendarDate }).refine(({ startsOn, endsOn }) => startsOn <= endsOn);
const outcome = z.strictObject({ decision: z.enum(['approved','declined']), note: z.string().trim().min(1).max(400) });
const attendanceAction = z.strictObject({ action: z.enum(['check-in', 'check-out']), workDate: calendarDate });
const migrations = ['001-employees.sql', '002-attendance.sql'].map((name) => fileURLToPath(new URL(`migrations/${name}`, import.meta.url)));

await serve('employees', migrations, (app, pool) => {
  app.get('/api/workspace', async (_req, res) => {
    const user = res.locals.user;
    requireRole(user, 'hr', 'manager', 'employee');
    const workDate = new Date().toISOString().slice(0, 10);
    const [{ rows: directory }, { rows: leave }, { rows: journal }, { rows: accounts }, { rows: attendance }] = await Promise.all([
      pool.query(`SELECT e.id,e.name,e.department,e.title,e.manager_id AS "managerId",m.name AS "managerName",e.starts_on::text AS "startsOn",
        CASE WHEN $1 = 'hr' OR e.id = $2 OR ($1 = 'manager' AND e.manager_id = $2) THEN e.balance END AS balance
        FROM employees e LEFT JOIN employees m ON m.id = e.manager_id ORDER BY e.department,e.name,e.id`, [user.role,user.id]),
      pool.query(`SELECT l.id,l.employee_id AS "employeeId",e.name,l.starts_on::text AS "startsOn",l.ends_on::text AS "endsOn",
        l.units,l.status,l.decision_note AS "decisionNote",l.decided_at AS "decidedAt", l.created_at AS "createdAt"
        FROM employee_leave l JOIN employees e ON e.id = l.employee_id
        WHERE $1 = 'hr' OR e.id = $2 OR ($1 = 'manager' AND e.manager_id = $2)
        ORDER BY l.status <> 'pending',l.created_at DESC,l.id LIMIT 100`, [user.role,user.id]),
      pool.query(`SELECT j.id,e.name,j.units,j.request_id AS "requestId",j.created_at AS "createdAt"
        FROM employee_leave_journal j JOIN employees e ON e.id = j.employee_id
        WHERE $1 = 'hr' OR e.id = $2 ORDER BY j.id DESC LIMIT 50`, [user.role,user.id]),
      user.role === 'hr' ? pool.query('SELECT u.id,u.name,u.email FROM "user" u WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE e.id = u.id) ORDER BY u.name') : { rows: [] },
      pool.query(`SELECT a.employee_id AS "employeeId",e.name,a.work_date::text AS "workDate",
        a.checked_in_at AS "checkedInAt",a.checked_out_at AS "checkedOutAt"
        FROM employee_attendance a JOIN employees e ON e.id = a.employee_id
        WHERE ($1 = 'hr' OR e.id = $2 OR ($1 = 'manager' AND e.manager_id = $2))
          AND (a.work_date >= $3::date - 29 OR a.checked_out_at IS NULL)
        ORDER BY a.work_date DESC,e.name,e.id`, [user.role,user.id,workDate]),
    ]);
    res.json({ directory, leave, journal, accounts, attendance, workDate });
  });

  app.post('/api/attendance', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'hr', 'manager', 'employee');
    const { action, workDate } = input(attendanceAction, req.body);
    const { rows: [profile] } = await pool.query('SELECT starts_on::text AS "startsOn" FROM employees WHERE id = $1', [user.id]);
    if (!profile) throw new Failure(403, 'Ask HR to link your employee profile.');

    if (action === 'check-in') {
      if (workDate < profile.startsOn) throw new Failure(422, 'You can check in on or after your employment start date.');
      const recorded = await pool.query(`INSERT INTO employee_attendance (employee_id,work_date)
        SELECT $1,$2::date WHERE $2::date = (now() AT TIME ZONE 'UTC')::date
        ON CONFLICT DO NOTHING RETURNING work_date`, [user.id,workDate]);
      if (!recorded.rowCount) throw new Failure(409, 'A check-in could not be recorded. Refresh to see your current shift.');
    } else {
      const recorded = await pool.query(`UPDATE employee_attendance SET checked_out_at = GREATEST(now(), checked_in_at)
        WHERE employee_id = $1 AND work_date = $2 AND checked_out_at IS NULL RETURNING work_date`, [user.id,workDate]);
      if (!recorded.rowCount) throw new Failure(409, 'You have no open shift to check out of.');
    }
    res.json({ action });
  });

  app.post('/api/employees', async (req, res) => {
    requireRole(res.locals.user, 'hr');
    const { accountId: id, department, title, managerId, startsOn, allowance } = input(staff, req.body);
    if (managerId === id) throw new Failure(422, 'An employee cannot be their own manager.');
    await transaction(pool, async (client) => {
      const { rows: [profile] } = await client.query(`INSERT INTO employees (id,name,department,title,manager_id,starts_on,balance)
        SELECT id,name,$2,$3,$4,$5,$6 FROM "user" WHERE id = $1
          AND ($4::text IS NULL OR EXISTS (SELECT 1 FROM employees WHERE id = $4)) RETURNING id`, [id,department,title,managerId,startsOn,allowance]);
      if (!profile) throw new Failure(404, 'This account or manager could not be found.');
      await client.query('INSERT INTO employee_leave_journal (employee_id,units,actor) VALUES ($1,$2,$3)', [id,allowance,res.locals.user.id]);
    });
    res.status(201).json({ id });
  });

  app.post('/api/leave', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'hr', 'manager', 'employee');
    const { startsOn, endsOn } = input(leaveDates, req.body);
    const result = await transaction(pool, async (client) => {
      const { rows: [profile] } = await client.query('SELECT starts_on::text AS "startsOn",balance FROM employees WHERE id = $1 FOR UPDATE', [user.id]);
      if (!profile) throw new Failure(403, 'Ask HR to link your employee profile.');
      if (startsOn < profile.startsOn) throw new Failure(422, 'Leave cannot start before the employment start date.');
      const { rows: [{ days }] } = await client.query('SELECT $2::date - $1::date AS days', [startsOn,endsOn]);
      if (days > 90) throw new Failure(422, 'A single request can span at most 91 calendar days.');
      const { rows: [{ units }] } = await client.query(`SELECT count(*)::int AS units FROM generate_series($1::date::timestamp,$2::date::timestamp,'1 day') d
        WHERE extract(isodow FROM d) BETWEEN 1 AND 5`, [startsOn,endsOn]);
      if (!units || units > profile.balance) throw new Failure(422, 'This request needs at least one weekday and must fit your remaining allowance.');
      const overlap = await client.query(`SELECT 1 FROM employee_leave WHERE employee_id = $1 AND status IN ('pending','approved')
        AND starts_on <= $3 AND ends_on >= $2`, [user.id,startsOn,endsOn]);
      if (overlap.rowCount) throw new Failure(409, 'This request overlaps existing leave.');
      const { rows: [created] } = await client.query(`INSERT INTO employee_leave (employee_id,starts_on,ends_on,units)
        VALUES ($1,$2,$3,$4) RETURNING id,units,status`, [user.id,startsOn,endsOn,units]);
      return created;
    });
    res.status(201).json(result);
  });

  app.post('/api/leave/:id/decide', async (req, res) => {
    const user = res.locals.user;
    requireRole(user, 'hr', 'manager');
    const id = input(z.uuid(), req.params.id);
    const { decision, note } = input(outcome, req.body);
    const result = await transaction(pool, async (client) => {
      const { rows: [leave] } = await client.query(`SELECT l.employee_id,l.units,l.status FROM employee_leave l JOIN employees e ON e.id = l.employee_id
        WHERE l.id = $1 AND e.id <> $2 AND ($3 = 'hr' OR e.manager_id = $2) FOR UPDATE OF l`, [id,user.id,user.role]);
      if (!leave) throw new Failure(404, 'This leave request is outside your approval queue.');
      if (leave.status !== 'pending') throw new Failure(409, 'Only pending leave can be decided.');
      if (decision === 'approved') {
        const deduction = await client.query('UPDATE employees SET balance = balance - $2 WHERE id = $1 AND balance >= $2', [leave.employee_id,leave.units]);
        if (!deduction.rowCount) throw new Failure(409, 'The employee has insufficient leave allowance.');
        await client.query('INSERT INTO employee_leave_journal (employee_id,request_id,units,actor) VALUES ($1,$2,$3,$4)', [leave.employee_id,id,-leave.units,user.id]);
      }
      const { rows: [saved] } = await client.query(`UPDATE employee_leave SET status = $2, decided_by = $3, decision_note = $4, decided_at = now()
        WHERE id = $1 RETURNING id,units,status`, [id,decision,user.id,note]);
      return saved;
    });
    res.json(result);
  });

  app.post('/api/leave/:id/withdraw', async (req, res) => {
    const id = input(z.uuid(), req.params.id);
    const updated = await pool.query("UPDATE employee_leave SET status = 'withdrawn' WHERE id = $1 AND employee_id = $2 AND status = 'pending'", [id,res.locals.user.id]);
    if (!updated.rowCount) throw new Failure(409, 'Only your own pending requests can be withdrawn.');
    res.json({ id, status: 'withdrawn' });
  });
});
