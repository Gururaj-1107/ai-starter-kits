# Studio 12 starter contracts

All four projects use the existing independent runtime layouts with release 12.0 metadata. Earlier portable baselines remain readable. Verify each packaged ZIP using site/stack-check.mjs after rebuilding the site.

| Starter | Runtime | Example and limits |
| --- | --- | --- |
| SchemaGuard | Python 3.13, FastAPI, DuckDB, 8067 | Check typed CSV columns, missing values and repeated keys. The database stores only the last summary. |
| LocaleFlow | Python 3.13, Flask, SQLite, 8068 | Compare flat JSON dictionaries by locale. Repair missing keys and placeholder mismatches to unlock export. |
| PipelineForge | Go, HTTP, SQLite, 8097 | Simulate an unlimited-worker schedule, detect missing prerequisites and cycles. Never execute task input. |
| QuotaHub | JDK 17, Spring Boot, PostgreSQL, 8092 | 100 simulated credits per workspace, row locks, idempotent reservations and commit, expiry. Database port 55439. Use disposable test data. |

Commands, technology marks, reviewed tasks, tests and sample steps come from the existing export system. Linux CI exercises PostgreSQL. Set CHECK_LEDGER_DB=1 to include the database on a Windows laptop with Docker. No real billing, cloud storage or provider credentials.
