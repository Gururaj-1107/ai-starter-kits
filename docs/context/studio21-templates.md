# Studio 21 templates

SplitCircle, GridWise, DebateFlow and CalibraTrack target ports 8121 to 8124. Verify all four with the actual browser ZIP path before counting them.

| Starter | Check after extraction |
| --- | --- |
| SplitCircle · FastAPI / SQLite | Pay part of a pairwise balance, reject overpayment and reopen history. |
| GridWise · Flask / DuckDB | Replace matching dates on repeated CSV import and compare flat and timed tariffs. |
| DebateFlow · Go / SQLite | Register an even number of teams, generate unique pairs and cast one ballot per match. |
| CalibraTrack · Spring Boot / PostgreSQL | Record an inspection, reject a duplicate and verify the latest failed inspection puts a unit on hold. |

Run node site/stack-check.mjs splitcircle gridwise debateflow calibratrack after the site build. Set CHECK_LEDGER_DB=1 on Windows for the live database test. Standalone manifests use release 21.0 and still accept 20.0. The 768 discovery fixtures include inspection booking vs equipment calibration.
