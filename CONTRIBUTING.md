# Contributing

Use the [issue forms](https://github.com/Gururaj-1107/ai-starter-kits/issues/new/choose) for broken exports, usability feedback, and starter proposals. Keep a pull request focused on one change. Use [private reporting](SECURITY.md) for vulnerabilities.

For repository-reviewed Community downloads, start with a starter proposal issue and link your public MIT-licensed source at an immutable commit. Include Docker Compose, the npm lockfile, a README, and a root `starterkit.json` using `schemaVersion: 1`, a unique slug, a numeric version, and `license: "MIT"`. Include synthetic examples and placeholders for secrets. The official reference package in Community shows the expected layout.

A maintainer inspects the source and checks the exact ZIP with `node community/review.mjs PATH_TO_ZIP`. Review authorship, notices, setup, and the extracted project in a disposable environment before adding its archive under `site/public/community/` and its checksum to `community/curated.json`. Downloads are named `<slug>-<version>.zip`. A removal PR removes both the listing and its published archive. Public direct uploads are a separate opt-in workflow.

## Quick start

Use the Node version in `.nvmrc`. From a fresh checkout:

```sh
npm ci
cd site
npm ci
cd ..
npm run site:dev
```

Open the printed URL, download an affected configuration, and follow the README inside the ZIP. The [verification section](README.md#verify) covers the full export matrix and browser test.

## Template checklist

- Register the starter and its supported combinations in `catalog/catalog.json`. Pin module versions and standalone lockfiles. Declare each output file and environment variable once.
- Record provenance for reused code and include the required notices. Use placeholders for environment secrets.
- Check that each affected ZIP extracts, installs, builds, and passes its own tests. Document the setup and operator steps and link them from the handoff.
- Update the exported tests when behavior changes. Run `npm run benchmark -- --check`. When the measured inputs change, regenerate the report with `npm run benchmark -- --write` and include it in the pull request.
- For a guided-catalog wave, add one realistic brief, compatible preset comparison, and first task per starter. Link each coverage claim to a working feature and name the exported check that exercises it. Keep requirements that the starter cannot cover visible as remaining or unclear work.

## Starter commands

From the repository root, run `npm run starter:create -- my-kit sqlite` or replace sqlite with postgres. Choose an unused lowercase ID. This copies a working example into a new folder with draft.json. It does not register or publish anything.

Replace the sample domain code, copy the adjusted manifest entry into catalog/catalog.json and remove draft.json before submission. Register capability labels, discovery metadata, first workflow and context fixtures. Replace example harness references with domain-specific tests. For Postgres register the roles and demo seed. For SQLite register the local workflow and Windows export selection. Update catalog count assertions and generated benchmark outputs. Keep local verification independent of hosted accounts.

- `npm run starter:inspect -- experiment-tracker` shows the resolved stack and setup.
- `node catalog/starter.mjs validate` prints a JSON report and exits nonzero on validation errors. Keyword overlaps are review suggestions.
- `npm run starter:test -- experiment-tracker` checks clean exported installations for one starter. PostgreSQL configurations require Docker.

Submit changes through a pull request. Community submissions remain subject to maintainer review.

## Contributing a feature

1. Run npm run feature:create -- my-feature study-planner for a draft. Supply a new lowercase ID and a local SQLite host. The command creates a manifest only.
2. Implement and test a concrete workflow in features/. Add the registration marker to a new compatible host when necessary. Use a dedicated GET /api/features/<id> route, safe mapped paths, idempotent migrations and bounded responses. Wire the panel and update features/check.mjs with selected, omitted and restart checks.
3. Declare the exact compatible template versions, capabilities, constraints, migration outputs and MIT provenance in catalog/catalog.json. Register each supported combination explicitly, keep the bare default and add coverage and negative tests. Update the benchmark fixtures and catalog counts.
4. Use npm run feature:inspect -- calendar, npm run feature:validate and npm run feature:test -- calendar, replacing calendar with the new ID. Run the full quality gates before merging. Keep D1 and deployment changes separate.

## Before requesting review
Use node catalog/contribution-review.mjs from a trusted checkout to inspect registered module licenses, expected tests, overlapping descriptions, preset compatibility and recent source commits. Run node catalog/starter.mjs validate for file and context coverage. These reports cannot certify a license or prove a test passed. Attach the exact reviewed revision, the passing quality workflow and any limitations. Keep unreviewed submissions separate and inspect them as data. Never run submitted code during metadata review.

## Prepare a contribution

Run `npm run starter:review -- practice` for source activity, possible overlap, license declarations and test mappings. Replace practice with the registered ID. Add `--pr` for an editable PR checklist. Git authorship does not confer maintenance responsibility. Include the intended maintainer, setup and workflow evidence in the PR.

Run `node community/quality-catalog.mjs --check`, `npm run site:build`, then `npm run test:demos -- practice` for the browser challenge. Keep preview code under site/play or in a site adapter. Include a first-change fixture and a clean ZIP restart assertion. User-submitted archives must never enter the browser demo compiler.

## Public repository review

The full preview accepts metadata for a public MIT GitHub repository through Community. The submitter must have publication rights. Include README.md, LICENSE, AGENTS.md, a screenshot, and starter-kit.json using the example in the form. No source upload or repository-write permission is required. Pin the full SHA and run CI on it. Do not include credentials. Revisions requested by a reviewer must use the same repository.

Reviewers must verify submitter rights, screenshot and documentation, overlapping submissions, dependency locks, compatibility and secret scanning. Inspect the workflow and logs of the exact successful public Actions run. Require evidence of installation, build, tests and startup in a disposable runner without credentials or privileged access. Never run third-party code on the application Worker or in a privileged checkout. Ask for changes if the evidence is incomplete. A green run alone cannot prove these checks. Promotion into the native generator requires a separate integration PR. The portfolio URL groups submissions by account and only exposes reviewed metadata. Download counts measure requests, not installs.
