# Run and stage saved projects

At the repository root install dependencies with `npm ci`. Install the dependencies in `site/` and `worker/`, then build the site with `npm run site:build` from the root.

## Local checks

```sh
node --test worker/projects.test.mjs
cd worker
npx wrangler d1 migrations apply DB --local
npm run test:d1
npx wrangler dev
```

The checked-in Worker configuration uses a placeholder database ID for local development. `npm run test:d1` bundles the release Worker and checks the normal authentication and project handlers against local D1 using two fixture accounts. It exercises sign-out, the project cap, and revision retention. The workspace becomes available when the Worker has a matching public origin and OAuth configuration. The browser suite tests ZIP export during a simulated saved-project API outage.

## Cloudflare staging

1. In `worker/`, authenticate `wrangler` with the maintainer’s Cloudflare account and create a D1 database on the free plan. Copy `wrangler.jsonc` to the ignored `wrangler.production.jsonc`, put the actual database name and ID in the copy, and give staging its own Worker name and database. Keep the checked-in local configuration reusable.
2. Register a GitHub OAuth application for the exact staging origin. Its callback URL is `https://STAGING_ORIGIN/api/auth/callback/github`. Set `BETTER_AUTH_URL` to the staging origin and use `wrangler secret put --config wrangler.production.jsonc` for `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and a random `BETTER_AUTH_SECRET` of at least 32 characters. Use separate credentials and storage for production.
3. Apply the reviewed migrations with `npx wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc`. Deploy the verified static build and Worker with `npx wrangler deploy --config wrangler.production.jsonc`.
4. From the root, run `node site/workspace.staging.mjs https://STAGING_ORIGIN/`. It opens a headed browser for real GitHub sign-in using a staging owner, a different staging user, and the owner again in a fresh browser context. It verifies private access, cross-session reads, revision restore, and sign-out, then cleans up the synthetic project. Set `PUBLIC_SITE_URL` to the staging origin and run `node --test site/browser.test.mjs` to exercise anonymous ZIP export, including an intercepted HTTP 503 from the workspace API. Use the Cloudflare dashboard to record reads, writes, and errors, and stay within the free tier.

Before a production migration, rehearse export and recovery against synthetic staging data. Keep the last verified Worker deployment available, and keep schema changes compatible with it. GitHub Pages has independent static deployment and rollback. Publish the v1.0 tag after the hosted sign-in and saved-project gates pass.
