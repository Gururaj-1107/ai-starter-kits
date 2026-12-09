import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';

export async function createTrackerAuth(database, secret, origin) {
  const auth = betterAuth({
    database,
    secret,
    baseURL: origin,
    trustedOrigins: [origin],
    rateLimit: { enabled: true },
    emailAndPassword: { enabled: true },
  });
  const migration = await getMigrations(auth.options);
  await migration.runMigrations();
  return {
    handler: toNodeHandler(auth),
    session: (headers) => auth.api.getSession({ headers: fromNodeHeaders(headers) }),
  };
}
