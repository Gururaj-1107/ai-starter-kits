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
