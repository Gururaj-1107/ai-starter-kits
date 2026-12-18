# Template updates | 16 December 2026

On work/vaidy, the header no longer offers Continue project. Documentation links to the local tools for diagnostics and upgrades. Existing /open/ links still work. See the [earlier workspace handoff](2026-12-16-workspace-tasks.md) for the task panel change.

The owner of a published GitHub listing can propose a new commit in My contributions. Public downloads keep the approved commit until independent review and CI verification succeed. The optional ZIP submission mode offers a prefilled form for a newer version with the same slug.

Local tests use synthetic identities and simulated GitHub responses. No live account or external template was changed. Before releasing the Worker, check the [repository migration](../WORKER.md#repository-updates) in staging and verify an approved update with a real test repository. No remote migrations or deployment were performed.

The site build, benchmark and 102 selected tests passed locally, including owner-only revisions, pinned downloads, stale review checks, CI verification and the Documentation route. Full Docker export tests remain unverified because Docker was unavailable.
