# Studio 20 closeout

After a reset, open CONTEXT.md, AGENTS.md and the linked product, engineering, goal and evidence files. Use Git for the current state. This record describes work on [PR 76](https://github.com/Gururaj-1107/ai-starter-kits/pull/76). A green job on an older commit does not authorize a later head.

## Where to resume

1. Run git status -sb, git fetch origin, git branch -r --no-merged origin/main and gh pr list. Compare the owner tip and the PR head. Preserve uncommitted changes.
2. Inspect gh pr view 76 --json state,headRefOid,baseRefOid,mergeCommit,statusCheckRollup. If open, inspect all checks for the current head before merging. See [CI recovery](studio20-ci-recovery.md).
3. If merged, verify the merge commit is an ancestor of origin/main. Sync work/gururaj by fast-forward only. Never discard new owner or teammate commits.
4. Run node catalog/context-check.mjs and check the local preview revision, homepage, login and one generated ZIP. Use [customer paths](studio20-customer-paths.md).

The owner and main started at 265451d. The fetched teammate tip was included in main on 30 December. The [implementation map](2026-12-28-studio20.md) describes the original changes. [Decisions and next steps](studio20-next-cycle.md) separates completed work from future proposals. Keep deployment and credentials separate.
