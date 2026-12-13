# Engineering map
Use the runtime in .nvmrc. Install locked dependencies separately at root, site and worker. Keep local test output in ignored .verify.

- Discovery starts at site/main.jsx and site/routes.mjs. Preserve browser history, subpath hosting, draft restoration and anonymous use. Use site/project-setup.mjs for configuration-specific commands and first workflow.
- Validate catalog/catalog.json via catalog/schema.mjs and engine.mjs. Only declared configurations may ship. catalog/compose.mjs selects safe text sources, pinned locks, environment placeholders and handoffs. site/vite.config.mjs loads packs on demand. Test extracted archives independently.
- SQLite single-user apps use local-workspace. Multi-user PostgreSQL apps use ops, Better Auth and server-enforced roles. Include migrations, repeatable synthetic demos, context/test mappings and restart tests. See CONTRIBUTING.md.
- site/project-import.mjs and project-version.mjs handle older exports. Preserve historical baselines when changing generated code. Never execute imported code or send briefs, reports, secrets or source off-device. Explicit saves only.
- site/delivery-plan.mjs enforces dependencies and invalidation. Keep v1 checkpoints readable. Preserve 2K/4K/8K handoff budgets. Benchmark supplied context separately from total agent usage.
- Worker and D1 power optional accounts and Community. Static Pages must work without these. Use disposable local D1 for tests. See ARCHITECTURE.md and WORKER.md.
- Follow .github/workflows/quality.yml for exact gates. Run npm test, npm run build, npm run site:build, npm run test:phase2, npm run test:increments, benchmark checks, import/upgrade tests and Worker suites as applicable. Record environment limitations and CI evidence separately.

- Continue project uses site/intelligence.worker.mjs and site/analysis.mjs for cancellable Babel parsing and token estimates. Checkpoints with decisions use v3. Preserve v1 and v2. Verification reports are unsigned local evidence. Rebuild historical snapshots only from a trusted revision. See CONTRIBUTING.md for starter commands.

## Project Architect
- catalog/blueprint.mjs is the shared version 1 schema. site/plan.jsx owns the five steps, site/architect.mjs resolves, prepares and stamps exports and site/architect-review.jsx presents the map, handoff and usage comparison. Never run imported files. Explicit saves use worker/projects.mjs and existing version triggers. Migration 0006 avoids the pending Community migration number.
- Feature contracts live in catalog/catalog.json. Resolve only declared presets and load separate feature packs. Preserve the base fingerprint for customizations. The comparison baseline for PR #29 is site/baselines/catalog-444a31c.json. Cache only per-open-project dependency graphs in memory.
- Run npm run feature:validate and node --test site/architect.test.mjs before the full quality gates. Test the browser under a repository prefix and use the 16-case context benchmark. Token estimates and manually imported totals have separate labels.
