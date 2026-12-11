# Contributing

Use the [issue forms](https://github.com/Gururaj-1107/ai-starter-kits/issues/new/choose) for broken exports, usability feedback, and starter proposals. Keep a pull request focused on one change. Use [private reporting](SECURITY.md) for vulnerabilities.

Use **Community** on a hosted Starter Kits instance to submit a complete React, Node.js, and PostgreSQL project for public download. Include Docker Compose, an npm lockfile, setup instructions, an MIT license, and screenshots. The submission form shows the required `starterkit.json` manifest. Maintainers review the exact ZIP before it appears in Community.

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
