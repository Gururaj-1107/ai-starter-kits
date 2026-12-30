# Reproducing the Studio 20 checks

Use the Node version in .nvmrc and Chrome for Playwright. Run npm test, npm run site:build, npm run benchmark -- --check, node site/studio-check.mjs and node site/performance.mjs from the repository root. The six Linux export groups together cover the React presets. The separate standalone jobs use the site download path.

## Database isolation

On 879afcd, [the Ubuntu standalone job](https://github.com/Gururaj-1107/ai-starter-kits/actions/runs/52300928215/job/161747353543) failed before starting RepairLoop. Docker could not bind 127.0.0.1:55442. The other eleven jobs passed. The port owner was unknown.

site/stack-check.mjs verifies the exported Spring URL and Compose mapping agree. In the temporary extraction it writes compose.test.yaml. Docker assigns a free loopback port and the test passes the resulting JDBC URL to Spring at launch. Both launches share the database volume. Finally the test removes that temporary Compose project and volume, even after a startup failure. The ZIP and documented customer settings keep their original ports.

To reproduce locally, start Docker, set CHECK_LEDGER_DB=1 on Windows, build the site and run node site/stack-check.mjs repairloop stockbridge. Repeat with a temporary listener holding 55442 to test isolation. Leave unrelated listeners and volumes alone. If the job fails, inspect the first error before cleanup. Check the published address, database health and application restart separately.

## Evidence boundaries

The final Windows phase 2 run before the harness change passed 156 tests with EXPORT_INDEX=0 and EXPORT_TOTAL=6. This was a single local export group plus browser coverage. The separate local unit run passed 107 checks. Local Worker and D1 checks passed 12. Use the PR for the current full matrix and the [verification record](studio20-verification.md) for earlier fixes.

The 30 December Windows collision test held port 55442 for the entire run. Both RepairLoop and StockBridge passed download, database startup, sample and restart checks. Docker removed both temporary volumes. All sixteen JDBC port defaults were checked against Compose.
