# Standalone 14.0

The catalog has 74 React starters with 123 configurations and 44 standalone kits. After building, run node site/stack-check.mjs sensorpulse citedesk pathgrid cupcycle. On Windows set CHECK_LEDGER_DB=1 to exercise PostgreSQL in Docker. Use disposable local data only.

| Project | Runtime and port | Contract |
| --- | --- | --- |
| SensorPulse | Python 3.13 FastAPI DuckDB 8071 | Ascending whole seconds aligned to the period. Count missing intervals and outliers. Retain only the last summary. |
| CiteDesk | Python 3.13 Flask SQLite 8072 | Save a paper once per normalized DOI across collections. Export a collection as BibTeX. No external metadata lookups. |
| PathGrid | Go SQLite 8099 | Four-direction route with weighted cells. Compare Dijkstra and A* on the same 4 by 4 grid. Persist the last run. |
| CupCycle | Java 17 Spring Boot PostgreSQL 8102 | Database port 55441. Serialize checkout and return per tag. Simulated deposits only. Use python check.py on a disposable server. |

For a new runtime, update the stack registry, marks, doctor probes, selection benchmark and ZIP startup tests together.
