import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { approvalDatabasePath } from './database.mjs';

try {
  const [id, extra] = process.argv.slice(2);
  if (!id || extra) throw new Error('Usage: grant-reviewer <registered-user-id>');
  const filename = approvalDatabasePath();
  if (!existsSync(filename)) throw new Error('Start Approval Requests and register the reviewer before granting access.');
  const db = new DatabaseSync(filename);
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    const user = db.prepare('SELECT id FROM "user" WHERE id = ?').get(id);
    if (!user) throw new Error('No registered user matches that ID.');
    db.prepare('INSERT INTO reviewers (user_id) VALUES (?) ON CONFLICT DO NOTHING').run(user.id);
    console.log('Reviewer access is enabled for the registered user.');
  } finally {
    db.close();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
