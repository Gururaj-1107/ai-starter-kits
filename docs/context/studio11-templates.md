# Studio 11 starter contracts

kits/studio11.mjs inherits the four runtime layouts in studio10.mjs. Source is packed from kits/<id>. Retain historical release support in site/portable.mjs. Each export includes a sample, three scoped follow-up tasks, local test commands, project documentation and a verifier.

| ID | Runtime | Local check |
| --- | --- | --- |
| cohortlab | Python, FastAPI, DuckDB, 8065 | Distinct members, gaps, segment filtering and CSV export. Import replaces the local snapshot. |
| timebridge | Python, Flask, SQLite, 8066 | Two IANA windows, ambiguous and missing hours, UTC calendar export. |
| cachelab | Go, SQLite, 8096 | FIFO and LRU replay, insertion TTL, hits and restart. |
| ledgercore | Java 17, Spring Boot, PostgreSQL, 8091 | Docker Compose database on 55438. Journal postings, duplicate keys, trial balance, concurrent reversals. Use sample data only. |

Run node site/stack-check.mjs cohortlab timebridge cachelab ledgercore after site:build. Linux exercises Docker and check.py. Windows normally packages Java. Set CHECK_LEDGER_DB=1 for a local Docker run of LedgerCore. Use a disposable test project. Customer databases are never part of the ZIP.
