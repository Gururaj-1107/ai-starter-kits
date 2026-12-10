# Starter Kits working context

## Current checkpoint

- v1.1.0 is public at `0945b214a80dab853d58d0579bfad8ca7fcd0f60`. The final catalog has 16 starters and 23 configurations. PR #16 includes both queue starters from PR #12 and purchasing from PR #17. PRs #6, #8, #9, and #4 are also on `main`. Linux and Windows checks passed in `48575292713`, and Cloudflare and Pages passed live browser checks.
- v2.0 candidate work covers phases 17–20. ZIP inspection, legacy verification, two three-way upgrade pilots, in-tab handoff, and six resume/upgrade benchmark cases are implemented. Local tests verified SQLite task preservation and the Inventory Operations PostgreSQL volume migration. Complete release CI and the hosted smokes before publishing v2.0.0.

## Plant Care Rounds contribution

- Proposal [#7](https://github.com/Gururaj-1107/ai-starter-kits/issues/7) adds a PostgreSQL and Better Auth Compose configuration from v1.0 `main`. Coordinators create schedules, and both plant care roles can complete dated occurrences. Plant Care Rounds is independent of PR #4 and the supplier workflow.
- Verify with `npm run build`, `npm test`, `npm run site:build`, `npm run test:phase2`, and `npm run benchmark -- --check`. Regenerate benchmark data after combining catalog contributions.
## Supplier Quote Comparison contribution

- Proposal [#5](https://github.com/Gururaj-1107/ai-starter-kits/issues/5) adds one PostgreSQL and Better Auth Compose configuration from v1.0 `main`. PR #4 covers different starters. The supplier workflow keeps the existing catalog schema, ZIP manifest, resolver, and saved-project API.
- Verify with `npm run build`, `npm test`, `npm run site:build`, `npm run test:phase2`, and `npm run benchmark -- --check`. The supplier export tests cover requester isolation, read-only review, same-request selection, concurrent writes, repeatable demo data, and data retention after Compose recreation.
- Refresh the starter and configuration counts and regenerate benchmark results when catalog changes land together.

## Public catalog redesign

- The catalog adds domain, workflow, stack, and deployment filters with eight results per page. Starter details show working features, tested configurations, and real screens where available. Results open a configuration matching the deployment filter.
- Verify using `npm run site:dev`, `npm run site:build`, and `npm run test:phase2`. The browser test covers configuration presets, clipboard sharing, a failed source-pack download, anonymous export during a saved-project outage, and ZIP contents. Set `PORTFOLIO_SCREENSHOT_DIR=docs/images` after building to refresh the desktop and mobile examples.

## Approved objective

Finish the hosted v1.0 gate in Phase 14. Phases 9–13 delivered the typed catalog, browser builder, optional saved-project stack, and PostgreSQL Inventory Operations and Incident Response starters in the release candidate.

After v1.0 passes its hosted release gates, deliver two catalog-only phases and ship v1.1. Phase 15 adds Assignment Review and Event Registration. Phase 16 adds Equipment Lending and Volunteer Scheduling. Each starter uses React, Express, PostgreSQL, and Better Auth with one Docker Compose configuration. Include synthetic seed data, domain invariant tests, a recommendation fixture, and a scoped AI handoff. Ship only configurations that pass clean-export verification.

Then deliver v2.0 in four phases. Phase 17 opens existing ZIPs in memory and detects changes using manifest v2, SHA-256 file hashes, and an immutable baseline. Phase 18 adds separate ZIP upgrades with three-way review and verifies one earlier baseline each for Task Tracker and Inventory Operations, including preservation of existing database records. Phase 19 generates reviewed, task-specific `AGENTS.md` and prompts and publishes six reproducible resume/upgrade cases with at least 50% median reduction in supplied input tokens. Phase 20 completes accessible browser flows, testing, GitHub release, and public deployment. Keep the optional workspace API and D1 schema compatible and keep imported ZIP contents local.

## Start here

- Use the Git checkout root. Leave `references/open-saas/` read-only. Use Node 24.23.0 and install dependencies at the root and in `site/`.
- The `v1.0.0` tag is the public recovery baseline. The v1.1 candidate includes the supplier and plant starters already on main, plus the four Phase 15 and 16 starters.
- Keep anonymous briefs, recommendations, AI handoffs, and ZIP exports local to the browser. Saving to the service requires a deliberate action and a signed-in account. Use the free hosting plan and synthetic QA data.
- Use this file as a handoff. Update completed gates, verification commands, findings, and the next concrete action before switching sessions. Record credentials by variable name only.

## Work in progress

- Continue on the shared `starter/pro-systems` branch. PR #16 landed the catalog redesign, advanced starters, Grocery purchasing, and the accepted Print and Translation work. The UI follow-up adds the featured starter gallery, self-hosted Geist and IBM Plex Mono, reduced-motion support, and browser documentation at `?view=docs`. The collaborator owns the merge into `main`.

- Grocery Management System [#13](https://github.com/Gururaj-1107/ai-starter-kits/issues/13), Retail E-commerce [#14](https://github.com/Gururaj-1107/ai-starter-kits/issues/14), and Employee Management System [#15](https://github.com/Gururaj-1107/ai-starter-kits/issues/15) use the v1.1 PostgreSQL role foundation. Grocery v0.2 includes purchasing, shortfall-to-order drafts, partial multi-lot receiving, and expiry-window filters. Each starter has one Compose export, synthetic data, browser workflow checks, and a focused handoff fixture.
- Print Shop Job Tickets and Translation Review Queue are tracked in proposals [#10](https://github.com/Gururaj-1107/ai-starter-kits/issues/10) and [#11](https://github.com/Gururaj-1107/ai-starter-kits/issues/11). The contribution builds on the reconciled v1.1 role registry and adds one Compose configuration per starter. Clean-export checks cover exclusive print claims, translation decisions and revision feedback, and database persistence.

- Branch `feature/v1-platform` is based on the released v0.2.0 tree. Track the v1.0 candidate in draft PR #3.
- Phases 9–10 have a typed browser builder and workspace UI, per-template lazy source packs, configuration links, a file preview, and a new visual layout. The Playwright browser flow exercises all five starters and the prior handoff and privacy scenarios.
- Phase 11 has a local Worker, GitHub Better Auth integration, D1 migrations, and optimistic project updates with bounded history. `cd worker` and `npm run test:d1` exercise the bundled release Worker with three fixture sessions across two identities on local D1. The test verifies isolation, cross-session reads, stale writes, restore, cascade deletion, project and revision caps, and session-specific sign-out. Wrangler also served a local OAuth initiation response. The real OAuth callback and hosted browser flow still need staging.
- Phases 12–13 have local Node and full Docker exports for Inventory Operations and Incident Response. The expanded local matrix verified twelve clean exports, including real nested starter tests, role controls, domain invariants, and PostgreSQL restart persistence. Earlier nested tests had silently skipped in Node; the parent test context is now removed for exported tests.
- Phase 14 has a reproducible six-case benchmark, screenshots of the browser and real synthetic starter data, a portfolio walkthrough, and staging instructions. Playwright proves the same files export anonymously when the saved-project API returns HTTP 503. `node --test worker/recovery.test.mjs` restores a populated synthetic Wrangler export into a clean local D1 database and tests the revision trigger after recovery.
- The candidate is in draft PR #3. Linux integration and Windows exports passed for `b6eb7e0` in GitHub Actions run `48481999249`. Wrangler authenticated via device authorization. The candidate is deployed at `https://starter-kits-staging.starter-kits-worker.workers.dev` with the two D1 migrations applied. Playwright passed against that origin, including anonymous export during a simulated workspace outage.
- Hosted recovery passed using a separate D1 recovery database. Export and import preserved the synthetic owner, project, and two revisions, and the recovery database recorded a third revision. The synthetic test records were removed from staging. Initial staging TLS and export-download errors cleared on retry.
- All staging OAuth secrets are configured. The deployed Worker reports `savedProjects: true`, rejects anonymous project access, and initiates GitHub OAuth with the exact callback URL. Hosted rollback restored Worker version `05bfdff7-e3bb-46ed-b05d-83dd3e8b59bc` and removed a probe asset while preserving the public site and workspace access checks.
- Google sign-in was rejected in the isolated test browser. A regular browser profile completed real GitHub OAuth on staging, then created a synthetic D1 draft with two revisions. An anonymous read returned HTTP 401. The maintainer asked to avoid further account switches, so the two-account checks ran against an isolated Cloudflare deployment of the same Worker. Better Auth test utilities provisioned two synthetic users and three sessions in the isolated D1 database. The normal hosted handlers passed project and history isolation, cross-session reads, revision restore, sign-out, and cascade deletion. The temporary Worker, fixture users, and synthetic staging draft were removed.
- Phase 14 passed. The production Worker at `https://starter-kits.starter-kits-worker.workers.dev` passed anonymous browser export and real GitHub OAuth with a session stored in its separate D1. PR #3 merged at `b521301443dcb91f697b1190bf2dd0a1353c5e91`, Pages deployment run `48487311352` and its live browser test passed, and the published `v1.0.0` tag points to that merge.
- Phase 15 passed on `feature/v1.1-catalog`. Assignment Review and Event Registration each passed clean Docker export, role authorization, workflow invariants, restart persistence, idempotent demo seeding, and rendered app preview checks. Catalog browser downloads and the eight-case input benchmark passed. Continue with Phase 16 equipment lending and volunteer scheduling. Keep v1.0.0 available as the fallback for the next release.
- Phase 16 added Equipment Lending and Volunteer Scheduling. Both clean Docker exports passed role checks, competing checkout or signup requests, restart persistence, repeatable demo seeding, and rendered preview checks. Catalog tests and the ten-case input benchmark passed. Verify the full matrix in the v1.1 PR, deploy the new catalog to staging and production, verify Pages, then tag v1.1.0. Use that tagged release as the pilot upgrade baseline for Phase 17.
