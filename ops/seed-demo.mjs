import { readFile } from 'node:fs/promises';
import { openPool, roles, transaction } from './database.mjs';

const kind = process.argv[2];
if (!Object.hasOwn(roles, kind)) throw new Error('Unknown starter.');
const db = openPool();
try {
  await transaction(db, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(591663, 1)');
    const { rows: [installed] } = await client.query('SELECT kind FROM starter_meta');
    if (installed?.kind !== kind) throw new Error('Start this starter before seeding its demo data.');
    await client.query(await readFile(new URL(`../${kind}/demo.sql`, import.meta.url), 'utf8'));
  });
  console.log('Demo data is ready.');
} finally { await db.end(); }
