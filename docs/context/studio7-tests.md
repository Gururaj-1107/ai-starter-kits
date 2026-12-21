# Studio 7 validation
Use the pinned Node runtime. Run node site/studio-check.mjs and the platform checks in quality.yml. Do not infer deployment from Git.

- Baseline source checks, local production build and D1 dry-run integration passed. Worker suite passed 12 tests. Migration 0014 includes report visibility and resolution tests.
- Extracted TransitLens and CampusGrid passed Python 3.13 tests and browser startup, sample and restart checks on Windows using a shared disposable virtual environment.
- Run node site/studio-check.mjs for 308 deterministic briefs and 16 standalone packages. Section anchors indicate a relevant symbol, not complete semantic coverage. Input token estimates do not measure agent usage.
- Use the protected PR for Linux and Windows clean installs, Go and Docker evidence. Local Go is absent and Docker was unavailable. Personal OAuth, remote migrations and deployment are out of scope.

## Follow-up checks
- Exclude SQLite previously ranked the wrong starters. Explicit exclusions and negative alternatives now have regression tests. The offline fixture set returned 308/308 top-three matches, including 96 generated paraphrases. This is a regression set, not an independent evaluation.
- All 16 expected source anchors present. Original twelve median reduction of instructions plus balanced excerpts vs instructions plus eligible source was 42.5%. Instructions with file references alone have a different denominator of cases (16) and median reduction of 84%.
- Windows npm test 79 passed and project isolation tests 2 passed. Loopback role checks passed for sign-in, drafts across sessions, revision restore and sign-out. The sample storefront passed bookmark and report moderation checks on an isolated preview. Mobile preview passed AI excerpt export, ZIP reopen, documentation, backup, reload, restore and deletion.
- First full local browser run had a timeout on Campus Placement Portal, then passed in isolation. Avoid concurrent rebuilds while running browser tests. Check the final PR head for full results. TransitLens export testing also imports the generated local report and restores a saved checkpoint.
