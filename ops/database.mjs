import { readFile } from 'node:fs/promises';
import pg from 'pg';

export { roles } from './roles.mjs';
export function openPool() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env.');
  return new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8, connectionTimeoutMillis: 5000 });
}

export async function transaction(pool, run) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function migrate(pool, kind, migration) {
  const migrations = Array.isArray(migration) ? migration : [migration];
  if (!migrations.length) throw new Error('At least one schema migration is required.');
  await transaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(591663, 0)');
    await client.query('CREATE TABLE IF NOT EXISTS starter_meta (id boolean PRIMARY KEY DEFAULT true CHECK (id), kind text NOT NULL, version integer NOT NULL)');
    const { rows: [installed] } = await client.query('SELECT kind, version FROM starter_meta');
    if (installed && (installed.kind !== kind || installed.version < 1 || installed.version > migrations.length)) {
      throw new Error('This database belongs to another starter or schema version.');
    }
    const pending = migrations.slice(installed?.version ?? 0);
    for (const file of pending) await client.query(await readFile(file, 'utf8'));
    if (pending.length) await client.query(`INSERT INTO starter_meta(kind, version) VALUES ($1, $2)
      ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version`, [kind,migrations.length]);
  });
}
