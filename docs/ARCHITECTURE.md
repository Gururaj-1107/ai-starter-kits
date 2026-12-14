# Starter Kits architecture

## Browser builder

The Vite site loads versioned catalog metadata first. Choosing a configuration resolves a fixed, tested module graph. A separate Vite module holds each starter’s source pack. The browser imports that pack on demand, composes a deterministic file map, and writes a ZIP. Token ranks load only when estimating a handoff. Share links contain the configuration ID and leave the brief in the tab.

The site emits static HTML entry points for Catalog, Compare, Configure, Open, Saved Projects, Log In, Documentation, Community, and Live Demo. They share the same browser entry module and support direct URLs on Workers and a Pages repository prefix. Navigation keeps the active brief, checklist, and ZIP inspection in tab memory. The route reader also accepts legacy query links such as `?view=docs` and `?configuration=tracker-local`.

Live demos use a full-page layout with the template’s own workspace controls and links back to the catalog and configuration. The preview route loads only the selected workspace. Vite scopes site and demo styles at build time so returning from a workspace restores the catalog layout and keeps its in-memory draft. The standalone demo HTML links use the same components.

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

## Local ZIP review and upgrade

The local project tool reads bounded ZIP archives and checks their paths, payload sizes, and file checksums. A verified baseline identifies the starter files independently of the imported ZIP. The upgrade planner compares the original, local, and target file hashes. It applies non-overlapping upstream changes and asks the user to resolve overlaps before writing a separate archive. ZIP inspection, previews, and handoff generation use in-tab memory.

Folder import checks normalized paths and limits before reading contents. It skips private and generated paths and offers ZIP import as the portable entry point. The lazy `b87175f` fingerprint snapshot retains the original manifest identity and file hashes for 32 configurations. Source-backed baselines enable bounded text diffs. Fingerprint-only baselines report file-level changes.

Resume checkpoints are versioned JSON files containing the reviewed task, acceptance checks, progress, and selected file hashes. Restoring a checkpoint flags stale selections for manual review. Preview and export use the same handoff files, with the existing tokenizer enforcing the chosen supplied-input budget before download.

The Build route manages delivery tasks with stable IDs and explicit prerequisites. The browser validates the dependency graph and derives status from each task’s review and recorded check outcomes. Editing a task definition invalidates its results and dependent results. Removing a task also clears its dependency links. `DELIVERY_PLAN.json` is a local project record excluded from baseline hashing and AI excerpts. Version 2 resume checkpoints can carry that plan alongside the existing task and selected file hashes. Version 1 checkpoints remain readable.

The Build and Open routes list test paths from the starter metadata and check them against the exported or reopened files. The selected handoff includes the task, its acceptance checks, a verification command, and explicitly approved context. The browser captures self-reported outcomes locally. It never executes imported project commands.

## Hosted workspace

Cloudflare serves the same static build and routes `/api/*` to the Worker. Better Auth supplies the owner ID from the session. D1 statements bind that ID on every project operation. A conditional update checks the version the browser last opened. A database trigger creates the matching revision and trims the history in the same write. Restoring an older revision creates a new current version. Deletion removes the revisions with the project.

The API starts with bounded JSON bodies, 25 projects per account, 10 retained versions per project, and a per-account write budget. GitHub sign-in and explicit storage are optional for browser generation. The existing Pages site remains a static fallback and has no access to cloud drafts.

## Community templates

The Community catalog delivers complete, reviewed ZIPs. Contributors sign in with GitHub and explicitly submit a project ZIP and screenshots. The browser checks the archive before upload. The Worker stores files in a private R2 bucket, verifies their checksums, and records submission state and file references in D1. A pending submission is immutable. Approving it updates the public listing to the approved revision in the same transaction. Unlisting removes public access to its revisions.

Approval also creates a stable public creator ID and byline for the contributor. The creator portfolio at `/community/?creator=ID` lists the contributor's current public templates. The guest API returns the public creator ID and byline. A portfolio becomes unavailable when its last listed template is unlisted. Contributors can share the canonical template link from My submissions for the current public revision.

Maintainers download and validate the archive and smoke-test the documented setup in a disposable environment. Public downloads stream the approved bytes from R2 as an attachment. Demo links open the creator's HTTPS site. A Worker with Community enabled and storage provisioned serves the catalog and submission routes.

## PostgreSQL starters

- **Inventory Operations:** The ledger uses a transaction lock to serialize stock changes for a small team. A conditional debit prevents negative balances. Credits and immutable movement rows commit with that debit. An idempotency key makes an identical retry safe.
- **Plant Care Rounds:** A care date falls on a schedule when it follows the first care date and its day interval. A conditional insertion records care only for eligible dates. A composite primary key keeps one completion per schedule and date under concurrent submissions.
- **Incident Response:** A conditional update checks the expected incident state before advancing it. Its timeline event commits in the same transaction. Acknowledgment and resolution timestamps produce separately tested metrics. Operator-provisioned roles govern both starters.
- **Supplier Quote Comparison:** Requesters can access their own requests and reviewers can read the team's requests. Quote insertion and final selection lock the same request row. The database enforces same-request selection with a composite foreign key, and the application records the winning quote, rationale, and timestamp in one update.
- **Grocery Management System.** Checkout locks affected products in SKU order and consumes sellable lots by earliest expiry. A checkout key binds a cashier's retry to the original cart and receipt. Purchasing locks the order before locking its products in SKU order. Each delivery commits the received quantities, lot balances, and journal entries together. A read-only snapshot calculates replenishment from sellable units and open-order remainders. The second Grocery schema migration applies to existing Grocery volumes in an advisory-locked transaction.
- **Retail E-commerce:** Checkout reserves available units and snapshots product names and prices. Cancelling a placed order releases its reservations. Shipping a packed order releases the reservations and deducts the shipped units from physical stock in the same transaction. Shoppers access their own order timelines.
- **Real-time Team Chat.** A signed-in user can create a private channel or a direct conversation. Writes serialize within a room so concurrent sends and read markers use the same message order. PostgreSQL stores history, unread cursors, and message retry keys. A single app process holds ephemeral typing and sends content-free change events to room members. The browser fetches the authorized conversation after an event or reconnect. The static demo links sample tabs in memory through BroadcastChannel.
- **Employee Management System:** HR links registered accounts to staff profiles with reporting lines. A per-employee lock protects leave overlap checks. Approval locks the request, checks the remaining weekday allowance, and commits the deduction with a unique journal entry. Managers approve only direct reports. Attendance uses a composite key for one shift per person per UTC day and a partial unique index for one open shift across dates. Checkout targets the original work date so a stale request cannot close a later shift. The workspace API scopes attendance to the employee, their direct manager, and HR.

The single-team model keeps these exports easy to run. Each ZIP includes a real database startup path, locked dependencies, the migrations, a synthetic demo seed, and verification commands. See the [portfolio walkthrough](PORTFOLIO.md) for the flows that exercise these decisions.

Print Shop Job Tickets claims queued work with a conditional PostgreSQL update. Once claimed, the assigned operator can mark the ticket ready and the dispatcher can record pickup. Translation Review Queue stores each review with its revision number in the same transaction that changes the outcome. A request for changes lets the contributor resubmit under the next revision number.

## Browser demo boundary

The catalog, starter details and configuration page link to the same full-page demo. The seven homepage highlights are a separate list. Each preview names the default configuration. Other presets remain selectable for download.

The Vite plugin in `site/play/plugin.mjs` enumerates trusted first-party modules at build time. It loads one screen at a time, leaves the normal React mount in the ZIP and redirects only the preview’s client calls. The worker registers the starter’s request handlers against an in-memory SQLite or PostgreSQL database. A serialized queue keeps writes and transactions on one connection. Tracker, Help Desk and Approval Requests use smaller in-memory adapters. The seven featured apps retain dedicated previews. None of these paths runs uploaded projects.

Sample identities let visitors explore roles without signing in. The exported applications keep their own server checks. Reset and retry discard demo state. The optional challenge observes completed actions, with no server-side progress writes. Chat synchronizes only with explicitly linked demo tabs.

### Behind the Click

The inspector listens to successful demo actions independently of challenge progress. `site/play/workflows.ts` maps supported events to reviewed outcomes. Keep only allowlisted labels and flags in memory. Never store request bodies, user input, identifiers or responses. A waitlist promotion is reported only after the demo shows the sample attendee as confirmed.

For a new walkthrough, add a starter prompt, an action matcher, a result label and three source references in that module. Each reference needs a unique anchor and a line count. `site/play/Inspector.tsx` loads the starter's source pack when a visitor opens a code view. The Vite build compares the excerpts and line numbers with the composed default project. These illustrate how the downloaded app works. The browser demo may use a local adapter. Keep inspector code outside the archive.

Test the mapping and route in `site/play/boundary.test.mjs` and drive the action in `site/play/check.mjs`.

### Browser checks

Run `npm run site:build` followed by `npm run test:demos` to check the complete catalog. Pass starter IDs after `--` for a subset. Set `STARTER_SCREEN_DIR` to an ignored review folder to capture synthetic workspaces for the catalog. Review screenshots before replacing files under `site/public/previews/`.
