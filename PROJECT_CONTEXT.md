# Starter Kits working context

## Approved objective

Deliver v1.0 in order. Phase 9 separates typed catalog and export data. Phase 10 improves the public builder. Phase 11 adds optional private saved projects. Phases 12 and 13 add Inventory Operations and Incident Response on PostgreSQL. Phase 14 verifies, documents, and releases the portfolio project.

After v1.0 passes its hosted release gates, deliver two catalog-only phases. Phase 15 covers education and events with assignment submission/review and event registration/waitlist workflows. Phase 16 covers field operations and community organizations with equipment lending and volunteer shift coverage workflows. Each starter needs runnable exports on the existing framework stack, synthetic seed data, domain invariant tests, a recommendation fixture, and a scoped AI handoff. Use the existing catalog contribution process and ship only configurations that pass clean-export verification.

## Start here

- Work in `product/`. Leave `references/open-saas/` read-only. Use Node 24.23.0 and install dependencies at the root and in `site/`.
- The current public baseline is v0.2.0, shipped from protected `main` through GitHub Pages. Its three starters and eight configurations are the regression baseline.
- Keep anonymous briefs, recommendations, AI handoffs, and ZIP exports local to the browser. Saving to the service requires a deliberate action and a signed-in account. Use the free hosting plan and synthetic QA data.
- Use this file as a handoff. Update completed gates, verification commands, findings, and the next concrete action before switching sessions. Record credentials by variable name only.

## Work in progress

- Branch `feature/v1-platform` is based on the released v0.2.0 tree. Track the v1.0 candidate in draft PR #3.
- Phases 9–10 have a typed browser builder and workspace UI, per-template lazy source packs, configuration links, a file preview, and a new visual layout. The Playwright browser flow exercises all five starters and the prior handoff and privacy scenarios.
- Phase 11 has a local Worker, GitHub Better Auth integration, D1 migrations, and optimistic project updates with bounded history. `cd worker` and `npm run test:d1` exercise the bundled release Worker with three fixture sessions across two identities on local D1. The test verifies isolation, cross-session reads, stale writes, restore, cascade deletion, project and revision caps, and session-specific sign-out. Wrangler also served a local OAuth initiation response. The real OAuth callback and hosted browser flow still need staging.
- Phases 12–13 have local Node and full Docker exports for Inventory Operations and Incident Response. The expanded local matrix verified twelve clean exports, including real nested starter tests, role controls, domain invariants, and PostgreSQL restart persistence. Earlier nested tests had silently skipped in Node; the parent test context is now removed for exported tests.
- Phase 14 has a reproducible six-case benchmark, screenshots of the browser and real synthetic starter data, a portfolio walkthrough, and staging instructions. Playwright proves the same files export anonymously when the saved-project API returns HTTP 503. Keep the v1.0 tag gated on hosted verification. The existing public Pages release is the recovery point.
- The candidate is in draft PR #3. Unblock hosting by connecting an authorized Cloudflare account and using a GitHub OAuth app for the exact staging origin. `wrangler whoami` confirmed this shell lacks authentication. Follow `docs/WORKER.md` and run its headed staging smoke before verifying quotas and rollback, then deploy production. Never paste OAuth secrets or tokens into chat or source files.
