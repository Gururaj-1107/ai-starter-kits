# Four new starters

The catalog has 74 React starters and 60 standalone projects. Each new project has sample data, a guided first run, source, checks and an editable AI task.

| Starter | Runtime | Check |
| --- | --- | --- |
| CarbonScope | FastAPI and DuckDB | Enter 100 units at 0.4, expect 40 kg, export monthly estimates. Factors are illustrative. |
| ExamSeat | Flask and SQLite | Assign fictional IDs to two halls. Reject duplicate or over-capacity assignments. |
| RateGate | Go and SQLite | Run five simulated requests with quota three. Advance one window and retry. |
| AssetPulse | Spring Boot and PostgreSQL | Register equipment, inspect a monthly schedule and verify a service entry survives restart. Use illustrative values. |

Build the site before node site/stack-check.mjs carbonscope examseat rategate assetpulse. On Windows use CHECK_LEDGER_DB=1 and Docker for the Java runtime check. Use a dedicated Python environment. Refresh the standalone benchmark after changing eligible source, then run the check without --write.
