# Run and stage saved projects

At the repository root install dependencies with `npm ci`. Install the dependencies in `site/` and `worker/`, then build the site with `npm run site:build` from the root.

## Local checks

```sh
node --test worker/projects.test.mjs
node --test worker/recovery.test.mjs
cd worker
npx wrangler d1 migrations apply DB --local
npm run test:d1
npx wrangler dev
```

The checked-in Worker configuration uses a placeholder database ID for local development. `npm run test:d1` bundles the release Worker and checks the normal authentication and project handlers against local D1 using two fixture accounts. It exercises sign-out, the project cap, and revision retention. The workspace becomes available when the Worker has a matching public origin and OAuth configuration. The browser suite tests ZIP export during a simulated saved-project API outage.

## Preview Community templates locally

The repository-reviewed catalog serves ZIPs as static files on both site variants. It works without D1, R2, or sign-in. Keep direct uploads disabled under the zero-spend release policy.

From the repository root, run `npm run site:build`, then `npm --prefix worker run preview:community`. Open [Community on the local preview](http://127.0.0.1:4181/community/). Use the sample User to submit a template and the sample Admin to review it. Both roles use the same local catalog, which starts with a downloadable Retail example. Sign out to switch roles. The preview listens on `127.0.0.1` and resets its in-memory data each time it starts.

The full preview on port 4181 combines both review paths. The ZIP form accepts a version 2 `starterkit.json`, README.md, LICENSE, PROJECT.md, AGENTS.md, prompts/task-1.md and a root dependency manifest. The repository path reads `starter-kit.json` at a pinned commit. Review returned drafts under My submissions. Replacing just one file keeps the other files in place.

## Repository updates

Apply D1 migration `0010_repository_updates.sql` after `0009_repositories.sql` before releasing the updated Worker. The local full preview applies both to a disposable database. The migration adds a private proposal to a listing and records the proposed commit in the revision history.

Authors use **Community → My templates → Submit update** to submit a new commit from the same repository. The author needs the same verified GitHub connection as for an initial submission. Maintainers review the proposed commit and confirm the matching successful Actions run. Public downloads keep using the last approved commit until approval replaces it. Withdrawing an update preserves the approved version.

## Stage Community templates

1. Use the staging Worker and staging OAuth setup below. Create a private R2 Standard bucket for staging. In the ignored staging configuration, add an `r2_buckets` entry with binding `COMMUNITY_FILES` and the staging bucket name.
2. Set `COMMUNITY_ENABLED` to the string `true` and set `COMMUNITY_REVIEWER_IDS` to the comma-separated Better Auth user IDs for the staging maintainers. Use the IDs in the staging `user` table after those maintainers sign in. Add a daily cron, for example `0 3 * * *`, to expire abandoned drafts and clean withdrawn uploads. Apply the D1 migrations through `0012_submission_guide.sql` before deploying the site and Worker to staging.
3. Use an ordinary GitHub test account to open **Community**, download a Retail starter ZIP, and add `starterkit.json` at its root before repacking. Use a unique slug, version `1.0.0`, and license `MIT`. Add a screenshot, then submit the ZIP. Verify the template stays private while pending.
4. Sign in separately as a maintainer. Download the pending archive and run `node community/review.mjs PATH_TO_ZIP` from the repository root. Match the printed slug, version, and SHA-256 to the submission. Check the screenshot, public GitHub repository, author rights, MIT license and notices. Review the source and follow the documented setup for the selected runtime in a disposable environment with no real credentials, production volumes, or access to private services. Run the project's documented smoke checks before copying the verified checksum into the approval form.
5. Request a change, resubmit a corrected archive, and enter the 14-factor [quality review](TEMPLATE_QUALITY.md) before approving it. Open a signed-out window to verify search, screenshots, the score breakdown, the download checksum, and the creator's demo link. Follow the author byline to check the portfolio score and verify the share link after a reload. Score any pre-existing listed releases from the maintainer queue before rollout. Unlist the pilot and verify its public detail and download links return HTTP 404. If the pilot was the creator's only listed template, the portfolio API must return HTTP 404 as well.

The default configuration leaves direct uploads disabled. Any future hosted pilot requires a separate budget and release decision. Turning `COMMUNITY_ENABLED` off disables the upload API without deleting listings or uploads. Repository-reviewed downloads stay available.

## Cloudflare staging

1. In `worker/`, authenticate `wrangler` with the maintainer’s Cloudflare account and create a staging D1 database on the free plan. Copy `wrangler.jsonc` to the ignored `wrangler.staging.jsonc`. Set the staging Worker name and the staging database name and ID in that copy. Keep the checked-in local configuration reusable.
2. Register a GitHub OAuth application for the exact staging origin. Its callback URL is `https://STAGING_ORIGIN/api/auth/callback/github`. Set `BETTER_AUTH_URL` to the staging origin and use `wrangler secret put NAME --config wrangler.staging.jsonc` for `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and a random `BETTER_AUTH_SECRET` of at least 32 characters.
3. Apply the reviewed migrations with `npx wrangler d1 migrations apply DB --remote --config wrangler.staging.jsonc`. Deploy the verified static build and Worker with `npx wrangler deploy --config wrangler.staging.jsonc`.
4. From the root, run `node site/workspace.staging.mjs https://STAGING_ORIGIN/`. It opens a headed browser for real GitHub sign-in using a staging owner, a different staging user, and the owner again in a fresh browser context. It verifies private access, cross-session reads, revision restore, and sign-out, then cleans up the synthetic project. Set `PUBLIC_SITE_URL` to the staging origin and run `node --test site/browser.test.mjs` to exercise anonymous ZIP export, including an intercepted HTTP 503 from the workspace API. Use the Cloudflare dashboard to record reads, writes, and errors, and stay within the free tier.

### Manual OAuth smoke

If GitHub or its identity provider blocks sign-in inside the test browser, use regular browser profiles already signed in to the two test GitHub accounts. Use synthetic project data and keep browser session credentials private.

1. Sign in on staging with the owner and save a synthetic draft. Find its project ID in the staging database using the synthetic title. Confirm the owner's profile can open the draft and read `/api/v1/projects/PROJECT_ID` and `/api/v1/projects/PROJECT_ID/versions`.
2. Sign in with a different GitHub account in a separate profile. Confirm the owner draft stays out of that account's list and both direct project URLs return HTTP 404 in the browser's Network panel.
3. Start a fresh staging session with the owner. Confirm the draft appears, save an edit as the next revision, and restore the earlier revision. Check the new version and restored brief in the original owner session. Sign out in the fresh session and confirm its requests return HTTP 401 while the original session keeps access. Delete the synthetic project and verify its revision history is gone.

## Recovery and release gate

1. Save a synthetic staging project and create a second revision. Create an empty recovery D1 database and bind its ID in a separate `wrangler.recovery.jsonc`. Use the commands below from `worker/` after verifying both bindings. The snapshot contains staging account and project records. Keep it in the ignored `.verify` directory and out of CI artifacts.

   ```sh
   npx wrangler d1 export DB --remote --config wrangler.staging.jsonc --output ../.verify/staging-recovery.sql
   npx wrangler d1 execute DB --remote --config wrangler.recovery.jsonc --file ../.verify/staging-recovery.sql
   ```

2. Verify that the recovery copy holds the same project and revision rows. Update the synthetic project's version in the recovery database and confirm its revision trigger creates a new history row. `node --test worker/recovery.test.mjs` exercises this round trip locally.
3. Capture the current staging Worker version ID with `npx wrangler deployments list --config wrangler.staging.jsonc`. Deploy a second staging version and roll back with `npx wrangler rollback VERSION_ID --config wrangler.staging.jsonc`. Check sign-in, project reads, and anonymous exports after rollback. Worker rollback reuses the D1 database, so keep migrations compatible with the previous version.
4. Provision production with its own Worker, database, and OAuth app. Repeat the deploy commands using the ignored `wrangler.production.jsonc`. Check OAuth and anonymous export on the production origin, then publish the v1.0 tag. GitHub Pages provides independent static deployment and rollback.


## Studio 4 providers
Configure independent pairs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in each environment's secret store. Register the exact public origin plus /api/auth/callback/google or /api/auth/callback/github. Set BETTER_AUTH_URL to the same origin. Use distinct OAuth clients, secrets and D1 databases per environment. Never copy provider secrets into Vite. Use sign-in in a separate window, then connect another identity with the same verified email from account settings. Automatic linking is disabled. Verify cancellation, existing accounts, linking, session revocation and sign-out separately on staging before release. The static mirror has no private API.

For the Studio 4 repository workflow set REPOSITORIES_ENABLED=true and apply migrations through 0009. Configure COMMUNITY_REVIEWER_IDS separately from creator accounts. This disables the legacy upload routes. The direct upload smoke steps above only apply to legacy instances. Follow [Studio 4](STUDIO_4.md) for the preview and future OAuth verification.
