import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function approvalDatabasePath() {
  return resolve(process.env.DATABASE_PATH ?? 'data/approvals.sqlite');
}

export function openApprovalDatabase() {
  const filename = approvalDatabasePath();
  mkdirSync(dirname(filename), { recursive: true });
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE;');
  try {
    const version = database.prepare('PRAGMA user_version').get().user_version;
    if (version > 1) throw new Error('This database belongs to a newer approval starter.');
    if (version === 0) {
      database.exec(readFileSync(new URL('./migrations/001-approvals.sql', import.meta.url), 'utf8'));
    }
    database.exec('COMMIT');
    return database;
  } catch (error) {
    database.exec('ROLLBACK');
    database.close();
    throw error;
  }
}
