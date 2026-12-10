# Starter Kits portfolio walkthrough

Starter Kits lets developers start with a working full-stack project and give their coding agent only the remaining work. The [v1.1 catalog release](https://github.com/Gururaj-1107/ai-starter-kits/releases/tag/v1.1.0) supplies the immutable source for the two upgrade pilots. The [architecture](ARCHITECTURE.md) and [hosted workspace guide](WORKER.md) describe the browser and optional cloud flows.

1. Open the catalog and enter a brief such as “track inventory transfers between two warehouses.” Pick Inventory Operations, inspect its file tree, and export the local configuration.
2. Follow the ZIP instructions to start PostgreSQL and the app. Register and provision a manager using the displayed account ID. Seed demo stock and transfer a kit between locations. Inspect stock balances and the movement audit trail.
3. Export Incident Response. Sign in as a responder, open an incident, acknowledge it, and resolve it. Review the timeline and response metrics. An observer can inspect the same incident with read-only access.
4. Open the AI handoff and inspect the selected files. The [starter benchmark](../site/public/benchmark-results.json) records scratch, full-context, and focused input counts.
5. Open a verified v1.1 `tracker-local` ZIP. Download a versioned copy, edit the tracker UI in that copy, then open it again. Review both versions when the upgrade identifies the overlapping UI changes. Keep your edit and download a separate upgraded ZIP.
6. Add a remaining task and choose a small excerpt in the resume editor. Preview and download its separate handoff ZIP. The [resume benchmark](../site/public/resume-benchmark.json) measures six fixed resume and upgrade examples. Its counts cover supplied input text.

## Screenshots

[Desktop builder](images/builder-desktop.png) · [Mobile builder](images/builder-mobile.png) · [Inventory Operations](../site/public/previews/inventory.png) · [Incident Response](../site/public/previews/incidents.png)

## Evidence

Run `npm run site:build`, `npm run test:phase2`, `node site/resume-benchmark.mjs --check`, and `node --test site/project-import.test.mjs site/upgrade-runtime.test.mjs` from the root. The browser test checks a real conflict selection and handoff. The runtime pilots reopen the existing SQLite and PostgreSQL data after applying the upgrade. The signed-in cloud smoke is a separate release gate.
