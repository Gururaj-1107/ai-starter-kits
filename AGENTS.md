# Starter Kits contributor context

- Start with `PROJECT_CONTEXT.md` then read `docs/ACTIVE_GOAL.md` and the relevant section of `docs/ENGINEERING_CONTEXT.md`. Keep it current during long work.
- Read `docs/ARCHITECTURE.md` for module boundaries and `docs/WORKER.md` for deployment. Work inside this repository and leave the upstream reference clone read-only.
- Use the Node version in `.nvmrc`. Run `npm test`, `npm run site:build`, `npm run test:phase2`, and `npm run benchmark -- --check` for changes to the builder or starter outputs. Run `node --test worker/projects.test.mjs` for workspace changes.
- Keep anonymous composition and briefs in the browser. Persist drafts only after an explicit save. Never copy credentials into tracked files, screenshots, or the handoff.

## Resume after any context reset
Open [CONTEXT.md](CONTEXT.md) first, follow the latest handoff link and use the recovery checklist.

For each work cycle create a fresh docs/context/YYYY-MM-DD-topic.md before the final review. Use a unique suffix for repeated topics. Record verified changes, test evidence, open dependencies and the next concrete check. Update the latest handoff link in CONTEXT.md. Preserve earlier notes as historical snapshots. Add focused files when a topic needs more detail. Never include secrets or personal data. Confirm later merges from Git history instead of creating a follow-up PR just to record its own merge.
 Follow the linked stack and release notes for the current task.
Every session, including after compaction, read PROJECT_CONTEXT.md, docs/ACTIVE_GOAL.md and docs/ENGINEERING_CONTEXT.md before editing. Check git status -sb, git log -1, fetch origin and inspect open PRs. Reconcile notes with code and test evidence. Resume the first incomplete task. Update the handoff after each phase and before stopping. Run node catalog/context-check.mjs. For completed work cycles use the protected PR procedure in PROJECT_CONTEXT.md and record merge evidence in Git. Never deploy as part of a merge.

After completing a cycle, start npm run preview:full and check http://127.0.0.1:4181/ and /login/ against the final source. Give the owner the verified local link and distinguish the branch, public releases, sample sessions and real OAuth tests. Keep the loopback process running. A preview restart resets its temporary data.

Read docs/COMPLETION_MATRIX.md after each reset. Update evidence at every phase, then run node catalog/context-check.mjs.
