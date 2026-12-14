import { PGlite } from '@electric-sql/pglite';
import wasm from '@electric-sql/pglite/pglite.wasm?url';
import init from '@electric-sql/pglite/initdb.wasm?url';
import bundle from '@electric-sql/pglite/pglite.data?url';

async function compile(url) {
  const response = await fetch(url);
  return WebAssembly.compile(await response.arrayBuffer());
}

export async function postgres({ schema, seed }, profiles) {
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    compile(wasm), compile(init), fetch(bundle).then(r => r.blob()),
  ]);
  const db = new PGlite({ pgliteWasmModule, initdbWasmModule, fsBundle });
  await db.exec('CREATE TABLE "user" (id text PRIMARY KEY, name text, email text, "emailVerified" boolean, "createdAt" timestamptz, "updatedAt" timestamptz)');
  await db.exec(schema);
  for (const { id, role, email } of profiles) {
    await db.query('INSERT INTO "user"(id,name,email) VALUES ($1,$2,$3)', [id, id, email]);
    await db.query('INSERT INTO staff_roles(user_id,role) VALUES ($1,$2)', [id, role]);
  }
  await db.exec(seed);
  return {
    connect() { return this; },
    release() {},
    async query(sql, values) {
      const result = await db.query(sql, values);
      return { rows: result.rows, rowCount: result.affectedRows || result.rows.length };
    },
  };
}
