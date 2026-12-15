# Account and Cloudflare release checklist

## Who needs an account?

- Guests can browse, configure and download ZIPs. They keep their data on this device.
- A first Google or GitHub sign-in creates a workspace. Sign in the same way to return. Cloud saves are explicit.
- To add the second login, open Account settings in the original workspace and connect the provider. Use the same verified address. A matching address alone never joins workspaces. Different accounts remain separate. Keep at least one working sign-in method.
- A repository submission or revision requires a connected GitHub identity. Signing in with GitHub counts. No private repository or write permissions are needed. Linking identifies the contributor. It does not establish code ownership. Maintainers must still review rights, the MIT license, public commit, metadata and passing CI at that commit. Review permissions come only from configured reviewer IDs.
- Disconnecting GitHub stops new submissions and revisions. Existing projects and the other login remain. Loopback sample roles are fixtures only.

## Local consent gate

1. In [Google Cloud clients](https://console.cloud.google.com/auth/clients), create a separate Web client. For testing, add your address under Audience. Use origin `http://localhost:4182` and redirect `http://localhost:4182/api/auth/callback/google`. Download the client JSON directly to `worker/.dev.vars.google.json` (ignored). Never commit credentials.
2. For a two-provider rehearsal, register a separate [GitHub OAuth app](https://github.com/settings/applications/new) with homepage `http://localhost:4182` and callback `http://localhost:4182/api/auth/callback/github`. Save the local app values in ignored `worker/.dev.vars.github.json` as `{"client_id":"...","client_secret":"..."}`. Alternatively set LOCAL_GITHUB_CLIENT_ID and LOCAL_GITHUB_CLIENT_SECRET in the preview process environment. Environment values take precedence. Never reuse a hosted secret here. Keep the existing hosted registrations.
3. In product run `npm run check:oauth` then `npm run preview:full`. Use http://localhost:4182/login/ for real OAuth. Temporary sample accounts run separately at http://127.0.0.1:4181/login/. Restarting resets both preview databases.
4. With disposable accounts, save a draft, sign out and return. Try the other provider before linking, then connect explicitly and reopen the same draft with the second login. Repeat in reverse. Verify cancelled consent, different email, blocked popup, logout, final login protection, denied submission without GitHub and a successful validation with GitHub. Record outcomes only, never tokens or personal data.

## Cloudflare gates for a later release

Run `npm run check:release-accounts` to inspect both local environment configs, hosted secret names and pending D1 migrations. A nonzero exit blocks release. This read-only check cannot verify provider consent or the correctness of secret values.

1. Freeze the tested main SHA. Require green CI and completed local consent. Build the site for the root path, check the entry budget and perform a Worker dry run. Use Workers static assets for the UI, the same Worker for /api and separate D1 databases per environment. Keep sample mode off and only use free resources.
2. Check the exact staging and production origins against BETTER_AUTH_URL. Register Google and GitHub independently for each environment using HTTPS and the same callback paths above. Preserve each existing BETTER_AUTH_SECRET. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET as Worker secrets. Verify Google audience, consent screen, support links and production access before public sign-in.
3. Before each environment change, record the existing Worker version, verify the D1 binding, export a protected backup, check pending migrations and rehearse recovery. Apply reviewed migrations through 0009 only after authorization. Set REPOSITORIES_ENABLED=true and COMMUNITY_REVIEWER_IDS for that environment. Keep legacy archive uploads off.
4. Release to staging first. Repeat the consent matrix, cross-account isolation, guest ZIPs, repository review, mobile themes and sign-out. Check denied actions and logs for private data. Block promotion for any failure. Confirm ongoing free-tier usage.
5. After owner approval deploy the same verified revision to production. Repeat smoke checks and watch authentication failures, 5xx errors and D1 usage. Roll back to the recorded Worker version if needed. Keep database changes backward compatible. A Worker rollback does not restore D1. No automatic deployment on merge.
