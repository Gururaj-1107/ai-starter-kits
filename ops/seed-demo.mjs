import { readFile } from 'node:fs/promises';
import { openPool, roles, transaction } from './database.mjs';

const [kind, accountId, ...extra] = process.argv.slice(2);
if (!Object.hasOwn(roles, kind)) throw new Error('Unknown starter.');
if (extra.length || (roles[kind].length ? accountId !== undefined : !accountId)) {
  throw new Error(roles[kind].length ? 'Pass only the starter name.' : 'Pass the Account ID of a registered demo user.');
}
const db = openPool();
try {
  await transaction(db, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(591663, 1)');
    const { rows: [installed] } = await client.query('SELECT kind FROM starter_meta');
    if (installed?.kind !== kind) throw new Error('Start this starter before seeding its demo data.');
    if (accountId) {
      const account = await client.query('SELECT id FROM "user" WHERE id = $1', [accountId]);
      if (!account.rowCount) throw new Error('No registered demo user matches that Account ID.');
      await client.query("SELECT set_config('chat.demo_account_id', $1, true)", [accountId]);
    }
    await client.query(await readFile(new URL(`../${kind}/demo.sql`, import.meta.url), 'utf8'));
  });
  console.log('Demo data is ready.');
} finally { await db.end(); }
