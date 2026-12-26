# Studio 17 starter checks

74 React starters with 123 presets and 56 standalone projects total 130.

| Project | Stack and port | Reproducible example |
|---|---|---|
| LogLens | FastAPI, DuckDB, 8077 | Record latency samples, reload p95 of 820 ms |
| ScholarFlow | Flask, SQLite, 8078 | Compare 85 to 80 and reload two outstanding documents |
| WebhookRelay | Go, SQLite, 8102 | Simulate a 503 then 200 and inspect both attempts |
| GrantLedger | Spring Boot, PostgreSQL, 8105 | Allocate 50000 cents, spend 12000, verify 38000 remaining |

Use node site/stack-check.mjs loglens scholarflow webhookrelay grantledger against the built site. Set CHECK_LEDGER_DB=1 on Windows to run the PostgreSQL example using Docker port 55444. Use disposable sample data. WebhookRelay sends no network deliveries. ScholarFlow handles example requirements only. GrantLedger moves no money.
