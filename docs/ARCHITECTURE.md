# Starter Kits architecture

## Browser builder

The Vite site loads versioned catalog metadata first. Choosing a configuration resolves a fixed, tested module graph. A separate Vite module holds each starter’s source pack. The browser imports that pack on demand, composes a deterministic file map, and writes a ZIP. Token ranks load only when estimating a handoff. Share links contain the configuration ID and leave the brief in the tab.

```mermaid
flowchart LR
  B[Browser builder] --> M[Catalog metadata]
  B --> P[Selected source pack]
  M --> C[Configuration resolver]
  P --> C
  C --> Z[ZIP and AI handoff]
  B -->|Explicit save| W[Worker API]
  W --> A[GitHub sign-in and Better Auth]
  W --> D[D1 projects and versions]
```

## Hosted workspace

Cloudflare serves the same static build and routes `/api/*` to the Worker. Better Auth supplies the owner ID from the session. D1 statements bind that ID on every project operation. A conditional update checks the version the browser last opened. A database trigger creates the matching revision and trims the history in the same write. Restoring an older revision creates a new current version. Deletion removes the revisions with the project.

The API starts with bounded JSON bodies, 25 projects per account, 10 retained versions per project, and a per-account write budget. GitHub sign-in and explicit storage are optional for browser generation. The existing Pages site remains a static fallback and has no access to cloud drafts.

## PostgreSQL starters

- **Inventory Operations:** The ledger uses a transaction lock to serialize stock changes for a small team. A conditional debit prevents negative balances. Credits and immutable movement rows commit with that debit. An idempotency key makes an identical retry safe.
- **Plant Care Rounds:** A care date falls on a schedule when it follows the first care date and its day interval. A conditional insertion records care only for eligible dates. A composite primary key keeps one completion per schedule and date under concurrent submissions.
- **Incident Response:** A conditional update checks the expected incident state before advancing it. Its timeline event commits in the same transaction. Acknowledgment and resolution timestamps produce separately tested metrics. Operator-provisioned roles govern both starters.
- **Supplier Quote Comparison:** Requesters can access their own requests and reviewers can read the team's requests. Quote insertion and final selection lock the same request row. The database enforces same-request selection with a composite foreign key, and the application records the winning quote, rationale, and timestamp in one update.

The single-team model keeps these exports easy to run. Each ZIP includes a real database startup path, locked dependencies, the migrations, a synthetic demo seed, and verification commands. See the [portfolio walkthrough](PORTFOLIO.md) for the flows that exercise these decisions.

Print Shop Job Tickets claims queued work with a conditional PostgreSQL update. Once claimed, the assigned operator can mark the ticket ready and the dispatcher can record pickup. Translation Review Queue stores each review with its revision number in the same transaction that changes the outcome. A request for changes lets the contributor resubmit under the next revision number.
