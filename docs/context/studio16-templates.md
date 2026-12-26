# Four standalone starters

74 React starters with 123 presets plus 52 standalone projects give 126 entries. Metadata lives in kits/studio16.mjs. Each starter ships its own setup, sample, verification and focused task instructions.

| Project | Local stack | Check after restart |
|---|---|---|
| StockSignal | Python FastAPI, DuckDB, 8075 | Sample reorder 17. Increasing stock changes the recommendation. |
| QuizForge | Python Flask, SQLite, 8076 | Answer 4, review the stored 1 / 1 result. |
| JobQueue | Go, SQLite, 8101 | One simulated failure followed by success on attempt two. |
| InvoiceFlow | Java 17 Spring Boot, PostgreSQL, 8104 | Partial payment leaves 2000 cents. Database port 55443. |

Run node site/stack-check.mjs stocksignal quizforge jobqueue invoiceflow against the built gallery. Use a disposable database for payment checks. On Windows set CHECK_LEDGER_DB=1 to exercise Docker. The queue handles a fixed word-count job. InvoiceFlow uses fictional data and has no payment processor. StockSignal places no orders. QuizForge is single learner.
