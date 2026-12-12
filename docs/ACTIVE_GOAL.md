# Developer experience milestone
Baseline PR #26 (be09228), 34 starters and 41 configurations. This change adds four workflows and startup diagnostics. Target 38 starters and 45 configurations. Owner branch work/gururaj. No deployment.

## Handoff
- Context split, equipment reservations, customer voting, hackathon teams and service status implemented. SQLite apps are single-operator. PostgreSQL apps need separate accounts and role grants.
- Run guide and no-Docker discovery implemented. doctor.mjs is generated from catalog/doctor.mjs and catalog/repairs.mjs. Reports are local failure codes. Older exports use their original README. Preserve the be09228 fingerprint archive.
- Local evidence during development includes four new clean ZIPs, two upgrade pilots, both increments, historical fingerprints and four benchmark checks. The existing Equipment Lending app remains separate from self-service Equipment Reservation Desk.
- Check gh pr list and gh run list before resuming. Require Linux integration and Windows exports on the reviewed PR revision before merging. If merged, confirm main and work/gururaj sync. The merged PR and its CI runs are authoritative for final results.
- Next research step after integration is six observed first-use trials per USER_TRIALS.md. Check discovery, successful local startup, recovery and usefulness of repair prompts. No real user results yet. Publishing remains separate.

## Template quality scores

- `feature/template-quality-scores` starts from PR #27 on `main`. The scorecard covers all 38 default starter configurations, the repository-reviewed ZIP, and maintainer-approved Community revisions. Review evidence, ratings, and coverage using [TEMPLATE_QUALITY.md](TEMPLATE_QUALITY.md).
- Local verification collected browser measurements and layout evidence for all 39 static scorecards. The unit, site browser, and Worker integration suites passed. The Worker tests cover atomic approval, current and historical scores, unlisting, and a checksum-bound legacy backfill.
- Before the hosted rollout, apply D1 migration `0005_community_quality.sql`, rehearse approval and legacy backfill on staging, and check existing published Community templates for missing scorecards. Follow the release process in [WORKER.md](WORKER.md).
