# Studio 16 checks

Windows local checks on 26 December 2026

- Build and 103 root tests passed. Worker projects, showcase and focused packet suites passed 5 tests combined.
- Studio discovery matched 648 of 648 synthetic top-three cases. The standalone benchmark reports 86% median estimated input reduction against full eligible context. Agent totals were not measured.
- Repair, recovery, team, delivery, resume, context and base benchmark checks passed.
- Exported starter runtime checks passed for StockSignal, QuizForge and JobQueue. Docker Desktop was initially stopped. InvoiceFlow passed after starting Docker and rerunning with PostgreSQL enabled.
- Mobile browser exercise on a temporary Worker covered review, publishing, follows, stars, saves, support question, cross-account reply, acceptance, search, inbox, reuse and deletion. The first pass caught a hidden bell. Moving it outside the collapsed navigation restored phone access.

Check the protected PR for Linux and all Windows export partitions. A local check alone cannot confirm remote CI. No live OAuth or public deployment tests.
