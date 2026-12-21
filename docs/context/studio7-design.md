# Studio 7 design
Keep briefs, source selection, checkpoints and diagnostics on device. Only explicit community actions go to the Worker. Untrusted archives must never run in the browser. Run only trusted test projects in CI.

- Guided brief constraints live in site/fit.mjs. The catalog keeps the existing filters. Ranking is deterministic. Ambiguous domain terms can miss.
- Local analysis uses Lezer for Python, Go and Java and Babel for JS/TS. The worker ranks excerpts, falls back to full files and blocks suspicious source. Inspect the preview for secrets and missed dependencies. No general secret detector is guaranteed.
- The checkpoint store retains up to 20 explicit saves per starter in IndexedDB. JSON backups include notes and a source fingerprint. No automatic cloud sync. Imported checks are self-reported. Packaging success alone does not test the database workflow.
- Standalone ZIPs carry optional verify.py and v7 snapshots. Older v6 snapshots remain readable. Inspect the local project before running anything.
- Template reports attach to a published revision. Owners and moderators can read reports. Moderators resolve them. Migration 0014 is additive. No changes to OAuth. Keep uploads and reviews separate.
- Local demo screenshots use synthetic data. TransitLens accepts a limited GTFS subset, CampusGrid fixes rooms before solving, ReturnFlow simulates refunds and QueueForge is a single worker. Keep them on loopback.
