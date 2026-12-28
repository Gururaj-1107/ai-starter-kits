# Four new local projects

The independent catalog has 68 starters. kits/studio20.mjs owns the metadata, sample, commands and scoped task paths. Standalone exports carry release 20.0 and recognize previous manifests.

| Project | Runtime | First check |
| --- | --- | --- |
| LabReserve | FastAPI and SQLite, 8117 | Book two hours, reject an overlap, cancel and schedule maintenance. |
| SpendScope | Flask and DuckDB, 8118 | Import twice, map a merchant and verify month totals and budget. |
| DeployWatch | Go and SQLite, 8119 | Record two versions and a rollback in one environment. No remote commands run. |
| StockBridge | Spring Boot and PostgreSQL, 8120 | Approve, dispatch and receive in parts. Confirm 300 total units. |

Use sample data on loopback. StockBridge uses Docker Compose on 55447. Its Python check writes test transactions and belongs on a fresh local database. Run node site/stack-check.mjs labreserve spendscope deploywatch stockbridge after the site build. Windows requires CHECK_LEDGER_DB=1 to exercise the database.
