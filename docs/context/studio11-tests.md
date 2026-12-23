# Studio 11 verification

Windows, Node 24.23.0, Chrome. Run commands from product with the pinned runtime.

- npm test passed 90 checks. Every supported upgrade matches clean runnable target files and reopens. Tests cover chaining, personal edits, deletions, conflicts, private paths and replaced evidence. Two record-based projects keep data through an upgrade and restart and respond on the new progress endpoint.
- npm run site:build passed. The first phase2 run caught a duplicate React key on preset changes. After the fix, a fresh build passed both the failing preset flow and the new phone-size upgrade conflict, download and reopen test. Use CI for the complete final browser and Docker matrix.
- node site/studio-check.mjs matched 528 of 528 synthetic briefs in the first three and reproduced the standalone report. npm run benchmark -- --check was run separately. Worker project tests passed 2/2.
- The four ZIPs were exercised through site/stack-check.mjs. Windows ran both Python workflows and downloads, Go replay and Java packaging. The separate CHECK_LEDGER_DB=1 run exercised PostgreSQL duplicate and concurrent reversal checks.
- site/feature-upgrade.test.mjs prints three o200k_base input comparisons. A brief alone takes 15–18 tokens, an extension request including two full source files takes 2,307–2,310 and a post-upgrade verification prompt takes 43–48. Tasks differ because the feature is already integrated. These are supplied inputs only. File reads, agent execution, output and total savings are unmeasured.

For synchronization and deployment status check the remote PR and Git history. Look for passing checks on the exact owner tip. Local sample login and live OAuth are separate.
