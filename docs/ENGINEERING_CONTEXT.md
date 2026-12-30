## Studio 21

[Current handoff](context/2026-12-30-studio21.md) · 146 starters across 74 React and 72 standalone projects. The creator checklist and private review notifications use migration 0020. Earlier sections are historical.

## Studio 20

[Resume](context/2026-12-30-studio20-recovery.md) · [CI recovery](context/studio20-ci-recovery.md) · [Customer checks](context/studio20-customer-paths.md) · [Next cycle](context/studio20-next-cycle.md)

[Recovery](context/2026-12-28-studio20.md) · [Design](context/studio20-design.md) · [Journeys](context/studio20-journeys.md) · [Composition](context/studio20-composition.md) · [Architecture](context/studio20-architecture.md) · [Handoff](context/studio20-handoff.md) · [Templates](context/studio20-templates.md) · [Verification](context/studio20-verification.md)

142 starters, 128 React presets and 18 optional modules. Choose a tested combination and review the files and input estimate before exporting. Use the verification note for gates and Git for merge status.

## Studio 19

[Recovery](context/2026-12-27-studio19.md) · [Design](context/studio19-design.md) · [Previews](context/studio19-previews.md) · [Architecture](context/studio19-architecture.md) · [Handoff](context/studio19-handoff.md) · [Starters](context/studio19-templates.md) · [Verification](context/studio19-verification.md). 138 starters. Find a project, try a workflow and review the exact ZIP documents. Verify integration via Git and CI. No public deployment.

## Studio 18

[Recovery](context/2026-12-27-studio18.md) · [Workspace](context/studio18-workspace.md) · [Analysis](context/studio18-analysis.md) · [Handoff](context/studio18-handoff.md) · [Community](context/studio18-community.md) · [Starters](context/studio18-templates.md) · [Verification](context/studio18-verification.md). 134 starters. Reopen a local project, review changes and prepare one verified task. Confirm merge via Git and CI. No public deployment.

## Studio 17

[Recovery](context/2026-12-26-studio17.md) · [Usage](context/studio17-usage.md) · [Workflow](context/studio17-lifecycle.md) · [Creators](context/studio17-community.md) · [Kits](context/studio17-templates.md) · [Tests](context/studio17-verification.md). 130 starters. Reported usage stays local. Confirm merge via Git and CI. No public deployment.

## Studio 16

[Recovery](context/2026-12-26-studio16.md) · [Support](context/studio16-community.md) · [Activity](context/studio16-notifications.md) · [Handoff](context/studio16-ai-context.md) · [Kits](context/studio16-templates.md) · [Tests](context/studio16-verification.md). 126 starters. Local sample accounts only. Confirm integration from Git and CI.

## Studio 15

[Recovery and evidence](context/2026-12-26-studio15.md) · [Publishing](context/studio15-publishing.md) · [Social](context/studio15-social.md) · [Design](context/studio15-design.md) · [Tests](context/studio15-tests.md). The reviewed project feed and four new standalone projects bring the catalog to 122 starters.

## Studio 14

[Handoff](context/2026-12-25-studio14.md) · [Architecture](context/studio14-architecture.md) · [Diagnostics](context/studio14-diagnostics.md) · [Starters](context/studio14-templates.md) · [Test status](context/studio14-tests.md). Guided setup, first workflows and private reports.

## Studio 13

[Handoff](context/2026-12-23-studio13.md) · [Team workflow](context/studio13-design.md) · [Starters](context/studio13-templates.md) · [Evidence](context/studio13-tests.md). 114 starters. Prepare a shared ZIP before editing, review two complete copies and recheck the merged result locally.

## Studio 12

[Recovery](context/2026-12-23-studio12.md) · [Design](context/studio12-design.md) · [Starters](context/studio12-templates.md) · [Evidence](context/studio12-tests.md). 110 starters. Compare earlier files, restore selected changes and prepare one focused repair locally. Verify branch integration and preview independently.

## Studio 11

[Recovery](context/2026-12-23-studio11.md) · [Feature upgrades](context/studio11-design.md) · [Starter contracts](context/studio11-templates.md) · [Evidence](context/studio11-tests.md). 106 starters. Extend a customized starter locally with explicit conflict review. Verify the protected PR and preview independently of production.

## Studio 10

[Recovery](context/2026-12-23-studio10.md) · [Import and handoff contracts](context/studio10-design.md) · [Test evidence](context/studio10-tests.md). 102 starters. Protected integration and local preview are separate from deployment.

## Studio 9

Follow [handoff](context/2026-12-22-studio9.md), [contracts](context/studio9-design.md) and [test record](context/studio9-tests.md).

# Engineering map
Use the runtime in .nvmrc. Install locked dependencies separately at root, site and worker. Keep local test output in ignored .verify.

- Discovery starts at site/main.jsx and site/routes.mjs. Preserve browser history, subpath hosting, draft restoration and anonymous use. Use site/project-setup.mjs for configuration-specific commands. Setup and catalog/prompt-guidance.mjs share catalog/first-workflows.mjs. Keep prompt checks deterministic and restrict file references in catalog/handoff.mjs to composed paths.
- Validate catalog/catalog.json via catalog/schema.mjs and engine.mjs. Only declared configurations may ship. catalog/compose.mjs selects safe text sources, pinned locks, environment placeholders and handoffs. site/vite.config.mjs loads packs on demand. Test extracted archives independently.
- SQLite single-user apps use local-workspace. Multi-user PostgreSQL apps use ops, Better Auth and server-enforced roles. Include migrations, repeatable synthetic demos, context/test mappings and restart tests. See CONTRIBUTING.md.
- site/project-import.mjs and project-version.mjs handle older exports. Preserve historical baselines when changing generated code. Never execute imported code or send briefs, reports, secrets or source off-device. Explicit saves only.
- site/delivery-plan.mjs enforces dependencies and invalidation. Keep v1 checkpoints readable. Preserve 2K/4K/8K handoff budgets. Benchmark supplied context separately from total agent usage.
- Worker and D1 power optional accounts and Community. Static Pages must work without these. Use disposable local D1 for tests. See ARCHITECTURE.md and WORKER.md.
- Follow .github/workflows/quality.yml for exact gates. Run npm test, npm run build, npm run site:build, npm run test:phase2, npm run test:increments, benchmark checks, import/upgrade tests and Worker suites as applicable. Record environment limitations and CI evidence separately.

- Continue project uses site/intelligence.worker.mjs and site/analysis.mjs for cancellable Babel parsing and token estimates. Checkpoints with decisions use v3. Preserve v1 and v2. Verification reports are unsigned local evidence. Rebuild historical snapshots only from a trusted revision. See CONTRIBUTING.md for starter commands.

## Project Architect
- catalog/blueprint.mjs is the shared v1 and v2 schema. site/plan.jsx owns the five steps, site/architect.mjs resolves, prepares and stamps exports and site/architect-review.jsx presents the map, handoff and usage comparison. Never run imported files. Explicit saves use worker/projects.mjs and existing version triggers. Migration 0006 avoids the pending Community migration number.
- Feature contracts live in catalog/catalog.json. Resolve only declared presets and load separate feature packs. Preserve the base fingerprint for customizations. The comparison baseline for PR #29 is site/baselines/catalog-444a31c.json. Cache only per-open-project dependency graphs in memory.
- Run npm run feature:validate and node --test site/architect.test.mjs before the full quality gates. Test the browser under a repository prefix and use the 50-case context benchmark. Token estimates and manually imported totals have separate labels.

## Studio recovery
The v2 blueprint adds studio settings and assignments keyed by task IDs. Validate with the shared schema and accept v1 plans. Migration 0007 broadens the project triggers to accept both versions. Worker tests run against disposable local D1. Run node catalog/context-check.mjs and the quality workflow checks. A portable progress report requires a matching plan fingerprint. Keep it local and require explicit review of conflicting results.
Historical baselines include 7d86929 for all 62 prior presets. Eight preservation tests cover seven SQLite upgrades and a PostgreSQL volume. Avoid claiming migrations for file-only upgrades. The short catalog examples are simulations. Full-page demos use the starter screens with temporary data and one optional challenge per starter. See docs/ARCHITECTURE.md for the worker boundary. Run clean ZIP tests to verify the real backends. A generated guide must preserve the memory recovery instructions for every agent profile.

Studio 2.0 uses optional v2 studio.models. The trusted records generator attaches behind the host middleware. SQLite pilot relationships are additive and non-cascading. No change to the hosted D1 schema. Use node --test site/records.test.mjs for exported record APIs.

Continue Project uses Babel in the browser to locate named functions. Scope snippets after explicit selection. Checkpoint comparison validates both inputs against the open project. Pending verification files are placeholders until tests run. For Studio 2.0 run node site/context-benchmark.mjs for the 50-case file selection benchmark.

The health panel identifies the next ready task and exports a summary only after validation of local evidence. Imported verification remains unsigned. Direct detail links use starter/?id= under the current site prefix.

Cycle 3 adds assets and career to the SQLite delivery harness and apartment, research and fleet to the PostgreSQL delivery harness. Test the CSV import preview, rollback, duplicate rejection and manager access. Keep inbox queries scoped to visible rows. Rebuild the seven local previews only from trusted source with node site/capture-starters.mjs.

The trials page holds six records in React state only. Do not record identifying data. Contribution review reads tracked metadata and Git history. The output is advisory. Run node community/quality-catalog.mjs --check when changing generated code. Keep direct uploads disabled. The optional AI Tools apps can connect to a local model only after setup.

Homepage previews use site/featured.mjs. After changing featured screenshots, run node site/gallery-assets.mjs with Playwright Chrome, rebuild the site, then run node site/performance.mjs. The 450 KB budget applies to the seven gallery previews. Catalog screenshots retain their full resolution.

Brief import uses ai-workspace/pdf.ts locally. Review up to 500 candidate statements and choose up to 24 within the blueprint limits. Matrix variations are synthetic.

Record schema comes from site/record-schema.mjs. Joins reference two earlier entities in SQLite. Feature combinations are an allowlist. Rebuild benchmarks after edits to features/panel.tsx or features/check.mjs. The Studio 2 baseline is catalog-4e58df9.json.

Studio 3 uses CONTEXT_INDEX.json to point at existing memory and task files. Resume budgets are 512 to 32000 with optional intent. Generated troubleshooting prompts use only predefined text. Benchmark variations are paired with the same labeled paths.

The five board starters share local-workspace/board-server.mjs with per-domain constraints. Run node site/capture-starters.mjs exchange rescue dispatch maintainer shiftboard on trusted code only. The production website uses demo adapters and lazily loaded browser database engines. Run npm run test:demos. Keep site/play code out of generated archives. Rerun benchmark, delivery-benchmark, resume-benchmark, repair-benchmark and context-benchmark after changes to exported code.
Named drafts in site/local-shelf.jsx require explicit saves. IndexedDB stores at most 50 versions and 2 MB. Backup restore merges entries by UUID. The sprint worksheet uses the reviewed task order and is advisory.


Studio 3 evidence lives in site/evidence.mjs and site/benchmark-dashboard.jsx under trials/#benchmarks. The 150-case benchmark uses 50 tasks at three paired intent/budget settings. Count cached tokens only once. Existing two-mode comparisons in site/usage.mjs remain supported. The browser tests cover network failure, retry, invalid imports and local-only use. The CI catalog job also exercises every demo. Keep production releases separate.

## Catalog integration

In site/catalog-view.tsx, genre and audience can be shared. Keep text, favorite selections and other filters out of shared catalog links. The panel has eight controls, including capabilities from the manifest. Require a single preset to match deployment and capability. Preserve its ID in comparison, setup and starter details. Validate detail page preset parameters against the selected starter. Test keyboard navigation, a 320 px viewport and partial rows. Cards use equal-width columns and 16:10 preview frames aligned at the top left.

Studio 4 uses site/session.ts and the existing Better Auth tables. The local preview has User and Admin roles. Dashboard metadata uses migration 0008 and owner-scoped revision checks. Profile deletion cascades to workspace data. Favorites merge and local upload require an explicit click. No provider tokens belong in the browser handoff.

Studio 4 Community uses REPOSITORIES_ENABLED=true to disable the old archive service and use /api/v1/community/repositories. Migration 0009 adds metadata, review history and counters. Maintainer IDs are server-only. Retain isolated legacy tests without enabling uploads in public or full-preview mode.

Studio 4 adds matching, lostfound and sharedcost to the PostgreSQL delivery harness and joblog and examprep to the SQLite harness. Recheck with node site/play/check.mjs matching lostfound sharedcost joblog examprep. Catalog path indices are transport-only. The manifest must survive pack/unpack unchanged. Keep e2c0d61 for the 113 prior configurations.

Run npm run preview:full with the pinned Node runtime. Local User and Admin identities are supplied exclusively by worker/community-preview.mjs. Never configure production to impersonate sample users. The staging script also accepts the exact loopback homepage for automated sign-in and isolation tests. See [Studio 4](STUDIO_4.md).

Studio 5 adds mentordesk, campusrepair, studygroup, proposals and pledges to the PostgreSQL delivery harness. Verify their browser workflows with node site/play/check.mjs mentordesk campusrepair studygroup proposals pledges. The previous 118 configurations use the ec75754 fingerprint inventory.


Studio 5 uses site/setup-panel.jsx for setup and keeps PROJECT_PLAN.md inside the export. The no-input starter prompt runs the original workflow. Review project and first prompt targets the current ready task. The setup panel and starter prompt need distinct React keys when a preset changes.

catalog/project-docs.mjs creates PROJECT.md and CONTEXT_INDEX.json v2 for quick exports. Planner exports supply the chosen guide and keep detailed architecture and memory. Project documents are separate from source hashes. The older implementation checklist, blueprint and delivery formats still apply. Validate the full set using node --test site/architect.test.mjs and npm run benchmark -- --check. See [local Google testing](STUDIO_5.md).

On Build, presets use feature labels from the catalog. The ZIP, PROJECT_PLAN.md, DELIVERY_PLAN.json and quick review share the ready task selected by catalog/project-docs.mjs. Keep prerequisite IDs in the prompt cache key. Run node --test --test-name-pattern="every starter selects|configuration previews|delivery plans preserve|compare, customize" site/browser.test.mjs after rebuilding. OAuth callback tests in worker/d1.test.mjs isolate outbound calls inside Miniflare. Keep those fixtures out of the Worker and real OAuth preview.

The full preview launcher in worker/oauth-preview.mjs starts the optional Google listener first if the ignored credentials file exists. Only a successfully started listener produces the local Google link on 4181. Keep sample accounts off the OAuth listener. Use npm run check:oauth to validate the file and docs/STUDIO_5.md for manual consent.

The two standalone stacks use kits/catalog.mjs and kits/export.mjs. The catalog filters them alongside the React options and site/stack-kit.jsx loads source files for the guest download. Do not send these archives through React-specific Studio restore, migration or verification. Test both real browser downloads with node site/stack-check.mjs after a site build in a Python 3.13 virtual environment with JDK 17. See README.md for screenshot regeneration.

The Python expansion uses lazy raw files and shared source helpers. See STACK_CONTEXT.md. Run site/performance.mjs after building and keep the 500 KB entry budget.

Google and GitHub logins share one workspace only after explicit matching-email linking. Disconnect uses the internal account row id. The Worker checks the GitHub connection on each repository submission or revision. Only isolated loopback sample roles may bypass it. See ACCOUNT_RELEASE.md. The site-mode preference moves with the header and syncs across tabs.

Local OAuth accepts optional ignored .dev.vars.github.json alongside the Google Web client. Use npm run check:oauth before restarting. Preserve active preview sessions while awaiting real consent checks.

## Studio 7

See [workspace handoff](context/2026-12-21-workspace.md) and [validation](context/studio7-tests.md). The catalog totals 90 starters. Test migration 0014 locally. Do not infer live OAuth or deployment from CI.

## Studio 8

See [the new handoff](context/2026-12-21-studio8.md), [implementation boundaries](context/studio8-design.md) and [evidence](context/studio8-tests.md). 94 starters, including 20 standalone exports. Local migration 0015 supports workflow retests. Keep releases, provider consent and observed trials separate.
