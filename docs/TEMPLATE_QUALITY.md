# Reviewing template quality

Starter Kits scores a specific release against the 14-factor product and engineering rubric. Assign each factor an integer from 0 to 5 and record public evidence. The score multiplies each weight by its rating divided by five. The Worker and catalog use the same rubric and calculation.

| Rating | Evidence |
| --- | --- |
| 0 | Missing or unverified for the reviewed release |
| 1 | Present with major gaps |
| 2 | Partly meets expectations |
| 3 | Meets expectations for the intended workflow and deployment |
| 4 | Strong evidence across the main workflow and relevant edge cases |
| 5 | Comprehensive evidence across the claimed scope |

## Collect evidence

- Review the exact ZIP and verify its checksum. Use an isolated, loopback installation with sample data. Follow the README from installation through the first workflow and record the configuration and scope tested.
- Check main actions, persisted state, and negative cases. Inspect the source and tests. Document role, concurrency, dataset, and deployment limitations where relevant. Keep private feedback in the requests for changes.
- Use `node community/review.mjs PATH_TO_ZIP --inspect http://127.0.0.1:PORT/` to record five cold Chrome navigations, the selected page’s document transfer size, axe findings, early keyboard tab stops, and overflow at phone, tablet, and desktop sizes. Install the site dependencies and use Playwright’s Chromium or set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome`. Use separate checks for app startup, resource use, workflow latency, and complete keyboard and screen-reader flows.
- For built-ins, set `STARTER_QUALITY_EVIDENCE_DIR=.verify/quality-evidence` when running the clean ZIP export tests to collect browser evidence alongside the default-configuration workflow checks. Review the app’s presentation and confirm that any linked evidence belongs to the evaluated export. The original default configurations passed the full clean-export suite on [main at b34652b](https://github.com/Gururaj-1107/ai-starter-kits/actions/runs/48991106162).

## Store or publish the review

- For built-ins and repository-reviewed downloads, use `node community/quality-catalog.mjs --inventory` to get current default configurations, fingerprints, and ZIP checksums. Update `catalog/quality-scorecards.json` in a reviewed PR. The production site build rejects missing, malformed, or stale scorecards. When changes are limited to a different configuration, the existing score still refers to the named default configuration.
- For a new Community submission, enter all ratings in **Maintainer queue**, verify the ZIP checksum, then approve and publish. Evaluate each subsequent revision separately. There is no minimum quality score for approval. The existing archive and licensing checks still apply.
- For a legacy listed release, open it in **Maintainer queue** and use **Publish quality score**. The Worker verifies the exact ZIP checksum and attaches the first score while preserving the existing approval. Before enabling public Community uploads, check the queue for any published rows still awaiting evaluation.

The Studio 2 merge reviewed the 49 contributor scorecards against their original fingerprints before refreshing them after shared README, role registry, test harness and registration changes. The ten additional assessments use exported workflow evidence. Ratings are editorial. A passing score does not certify accessibility, security or performance.
