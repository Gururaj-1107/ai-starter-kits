## Studio 21

[Current handoff](context/2026-12-30-studio21.md) · [Standalone verification](context/studio21-templates.md) · [Local D1 changes](context/studio21-database.md)

# Integration and preview recovery

## Branches

Owner changes go through work/gururaj into main. Check origin/work/vaidy for teammate commits. Preserve attribution and branch history. Use `git merge-base --is-ancestor origin/work/vaidy origin/main` to verify inclusion. A zero exit means the fetched tip is already included.

## Checks and recovery

Inspect `gh pr list`, then `gh pr view NUMBER` and `gh pr checks NUMBER`. Confirm the reviewed head matches the owner tip. Check every required job including both standalone operating systems. Inspect failures with `gh run view RUN_ID --log-failed`. Fix and rerun before merging. After the merge fetch again and fast-forward local main and work/gururaj. Push the synchronized owner branch. Compare HEAD, origin/main and origin/work/gururaj. Never force push.

## Preview

Use `npm run preview:full` on the pinned Node runtime. Restarting drops temporary sample data. Check the revision banner and `node site/workspace.staging.mjs http://127.0.0.1:4181/`. Verify the actual starter URLs before sharing them. A local link works on the owner's machine while the process runs. A GitHub merge does not identify the public Worker version.

Google access needs a dedicated local client. See [setup](STUDIO_5.md). Never put secrets into Git or chat. Sample roles, simulated callbacks and real provider consent are separate checks. Use the last confirmed result only.

Check the standalone jobs for both platforms. See [database isolation and test coverage](context/studio20-ci-recovery.md). Use node catalog/context-check.mjs for current counts. Leave OAuth and deployment separate.

Use [ACCOUNT_RELEASE.md](ACCOUNT_RELEASE.md) for real consent, repository access, staging and production checks. Keep Cloudflare changes separate from PR merges.

Linux integration requires Linux runtime and browser plus all six Linux export groups. Each group tests a disjoint share of Docker and local configurations based on the matrix index. Local npm run test:phase2 still covers both complete suites.

Run npm run check:release-accounts before staging. Resolve missing bindings, reviewer configuration and pending migrations via ACCOUNT_RELEASE.md. This command never deploys.

## Studio 6
See [cross-stack evidence and follow-up](context/2026-12-21-studio.md). Verify the final PR checks and browser version before sharing. The twelve portable ZIPs have a separate continuation path. Check the review history migration 0013 locally before any release.

## Studio 7

See [workspace handoff](context/2026-12-21-workspace.md) and [validation](context/studio7-tests.md). The catalog totals 90 starters. Test migration 0014 locally. Do not infer live OAuth or deployment from CI.

## Studio 8

See [the new handoff](context/2026-12-21-studio8.md), [implementation boundaries](context/studio8-design.md) and [evidence](context/studio8-tests.md). 94 starters, including 20 standalone exports. Local migration 0015 supports workflow retests. Keep releases, provider consent and observed trials separate.
