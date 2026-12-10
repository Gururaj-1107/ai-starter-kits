# Starter Kits portfolio walkthrough

The [public v0.2 release](https://github.com/Gururaj-1107/ai-starter-kits/releases/tag/v0.2.0) is the production baseline while the v1 workspace awaits hosted verification. The v1 candidate is runnable from source. See the [architecture](ARCHITECTURE.md) and [hosted workspace guide](WORKER.md).

1. Open the catalog and enter a brief such as “track inventory transfers between two warehouses.” Pick Inventory Operations, inspect its file tree, and export the local configuration.
2. Follow the ZIP instructions to start PostgreSQL and the app. Register and provision a manager using the displayed account ID. Seed demo stock and transfer a kit between locations. Inspect stock balances and the movement audit trail.
3. Export Incident Response. Sign in as a responder, open an incident, acknowledge it, and resolve it. Review the timeline and response metrics. An observer can inspect the same incident with read-only access.
4. Open the AI handoff and inspect the selected files. The [benchmark](../site/public/benchmark-results.json) records scratch, full-context, and focused input counts. It measures supplied text, so evaluate it alongside the reproducible export tests.

## Screenshots

[Desktop builder](images/builder-desktop.png) · [Mobile builder](images/builder-mobile.png) · [Inventory Operations](../site/public/previews/inventory.png) · [Incident Response](../site/public/previews/incidents.png)

## Evidence

Run `npm run site:build`, `npm run test:phase2`, `npm run benchmark -- --check`, and `node --test worker/projects.test.mjs` from the root. The export suite covers clean ZIPs, permissions, concurrent requests, and restart persistence. The signed-in cloud smoke run is a separate release gate.
