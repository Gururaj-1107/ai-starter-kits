# Studio 7 validation
Use the pinned Node runtime. Run node site/studio-check.mjs and the platform checks in quality.yml. Do not infer deployment from Git.

- Baseline source checks, local production build and D1 dry-run integration passed. Worker suite passed 12 tests. Migration 0014 includes report visibility and resolution tests.
- Extracted TransitLens and CampusGrid passed Python 3.13 tests and browser startup, sample and restart checks on Windows using a shared disposable virtual environment.
- Run node site/studio-check.mjs for 308 deterministic briefs and 16 standalone packages. Section anchors indicate a relevant symbol, not complete semantic coverage. Input token estimates do not measure agent usage.
- Use the protected PR for Linux and Windows clean installs, Go and Docker evidence. Local Go is absent and Docker was unavailable. Personal OAuth, remote migrations and deployment are out of scope.
