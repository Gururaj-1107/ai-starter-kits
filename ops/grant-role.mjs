import { openPool, roles } from './database.mjs';

const [kind, role, userId, ...extra] = process.argv.slice(2);
if (!Object.hasOwn(roles, kind) || !roles[kind].includes(role) || !userId || extra.length) {
  console.error('Usage: grant-role <role> <registered-user-id>');
  process.exitCode = 1;
} else {
  const db = openPool();
  try {
    const result = await db.query(`INSERT INTO staff_roles (user_id, role)
      SELECT u.id, $2 FROM "user" u CROSS JOIN starter_meta m WHERE u.id = $1 AND m.kind = $3
      ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role`, [userId, role, kind]);
    if (!result.rowCount) throw new Error('No registered account matches that ID in this starter.');
    console.log(`Granted ${role} access.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally { await db.end(); }
}
