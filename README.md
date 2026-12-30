# Starter Kits

[Explore feature composition](docs/context/studio20-composition.md) or press Ctrl/⌘ K to find a starter. Browse 146 starters, download a working project and review your next AI-assisted change locally. [Resume a workspace](docs/context/studio18-workspace.md), compare an updated ZIP and [prepare a focused AI task](docs/context/studio18-handoff.md).

Try a [sample workflow](docs/context/studio19-previews.md) and [review the handoff](docs/context/studio19-handoff.md) before downloading.

## First run

Open **Run & troubleshoot** on a starter or follow START_HERE.md in the ZIP. Use a trusted extracted copy, keep credentials private and try FIRST_WORKFLOW.md. The optional [setup checker](docs/context/studio14-diagnostics.md) reports prerequisites. Import verification.json separately in Continue project for build and test evidence. Review NEXT_TASK.md before asking an agent to change anything.

## Build with teammates

[Search setup answers and ask a question](docs/context/studio16-community.md) or [prepare a focused AI handoff](docs/context/studio16-ai-context.md). Community actions require a configured Worker. Guest ZIPs and local context tools work without an account.

[Token Insights](docs/context/studio17-usage.md) records self-reported sessions in this browser. Use [Continue Project](docs/context/studio17-lifecycle.md) to compare edits, prepare an agent-specific task and avoid sending previously supplied files twice.

Assign work, export a focused prompt for each task and prepare a shared ZIP in Continue project before editing. [Review the team workflow](docs/context/studio13-design.md) to combine changes locally. The catalog now offers 146 starters, including [four new full-stack examples](docs/context/studio21-templates.md).

[Submit a template for review](docs/context/studio21-review-workflow.md) and respond to individual issues in My submissions.

Share a project story in Community with a cover, stack and demo or repository. A reviewer approves changes before publication. Use **Build something similar** to select ideas for your own starter. See [publishing and local testing](docs/context/studio15-publishing.md).

## Python and Java starters

Search the catalog for DuckDB or Java 17. Solar Yield Lab imports daily photovoltaic measurements into DuckDB and renders target comparisons in Flask. Charge Queue uses the JDK HTTP server and a locally persisted waiting list. Both ZIPs include a sample workflow, tests, setup commands and a customizable AI task. They run locally for one operator. Continue Project accepts both collections. Module mixing and hosted drafts apply to the React collection.

After building the site, run node site/stack-check.mjs with Python 3.13 in an activated virtual environment, JDK 17 and Chrome. This installs the Python starter requirements in that environment. Use --capture to refresh screenshots from the synthetic workflow.

Starter Kits is a browser-first catalog for working full-stack projects. Browse starters or enter a brief for recommendations, choose a compatible configuration, and download a ZIP. The editor keeps the brief in the current tab and builds the archive locally.

Run `npm run preview:full` after installing the locked root, site and worker dependencies. Open [the local preview](http://127.0.0.1:4181/) for temporary User and Admin accounts. See [Studio 4](docs/STUDIO_4.md) for the walkthrough and provider limits.

[Studio 5 guide](docs/STUDIO_5.md) covers local Google testing, PROJECT.md, one-task prompts and resuming from a ZIP.

[Public static builder](https://gururaj-1107.github.io/ai-starter-kits/) · [Releases](https://github.com/Gururaj-1107/ai-starter-kits/releases) · [Portfolio walkthrough](docs/PORTFOLIO.md) · [Architecture](docs/ARCHITECTURE.md)

## Try a starter

Select a catalog thumbnail or title to configure a starter. The stars show its evaluated quality score converted to a five-point scale. Open **Details** for the exact score out of 100, workflow, setup, favorites and comparison.

Choose **Try live demo** on the starter’s detail page. Each demo opens in the same tab with sample data and identifies the default configuration. You can explore freely or select **Try challenge**. In Event Registration, cancel a confirmed booking and switch to **attendee-3** to see the waitlist promotion.

**Retry challenge** restores the starting data and clears your progress. **Explore freely** hides the challenge without undoing your work. Download a ZIP to run the app with its own database and the sign-in options you selected.

In Grocery, Retail, Employee Management and Event Registration, turn on **Behind the Click** before you act. Minimize the panel, then complete a sale, place or pack an order, request or approve leave, or register for or cancel an event. Reopen the panel to see what happened. Choose **Frontend**, **Backend** or **Database** to see the matching code from the default download, with its file path and line numbers. **Copy code** copies that excerpt.

The last ten supported actions stay in memory while you explore or follow a challenge. Closing the inspector, resetting the demo or leaving clears the history.

## Plan a project

Open **Start a project** in the local build to turn a brief into a reviewed blueprint. Inspect the architecture, pick compatible features, choose an agent profile and download the project. [Project Architect](docs/PROJECT_ARCHITECT.md) explains blueprint portability, the new starters and how to compare recorded usage.

## Run the catalog

Use Node **24.23.0** and run these commands from the checkout root.

```sh
npm ci
cd site
npm ci
cd ..
npm run site:dev
```

Open **Documentation** in the catalog for the quickstart, setup commands, coding prompts, and saved projects guide.

#Try a [sample workflow](docs/context/studio19-previews.md) and [review the handoff](docs/context/studio19-handoff.md) before downloading.

## First run and local diagnostics

Choose **No Docker required** for SQLite projects or use Compose for a multi-account workflow. Try Hackathon Team Manager for a local roster, Incident Status Dashboard for manual availability and maintenance, Equipment Reservation Desk for self-service reservations, or Customer Feedback Roadmap for account-scoped votes.

Extract the ZIP and follow its README. Run `npm run doctor` before startup. Compose configurations check Docker by default. Use `npm run doctor -- --local` to check a host Node setup. The check returns exit code 1 on detected issues. It does not install dependencies, change data or test the application itself.

For help, paste only the JSON line from `node doctor.mjs --json` into **Troubleshoot startup** in the builder or reopened project. Reports contain only version, configuration, mode and failure codes. Never paste logs or environment values. Review the proposed repair prompt locally. Reproduce the [repair comparison](site/public/repair-benchmark.json) with `node site/repair-benchmark.mjs`. It measures supplied text only and excludes agent activity.

Browse 74 starters with 123 configurations. Filter by genre and audience to share those choices in a link. Select a starter to see a fit report with matched capabilities and their exported verification files. Turn a gap into a reviewed task and preview the exact handoff text before export.

Compare compatible presets against your required setup, then customize the selected starter and export a `PROJECT_PLAN.md` checklist. Reopen the ZIP to recover that checklist and prepare the next AI task. The browser can inspect an ordinary project ZIP as well. Verified Starter Kits baselines enable change detection, and the supported upgrade pilots add a reviewed upgrade path.

Open Compare to check the required tools, environment variables, and accounts. The ZIP includes a setup checklist in `PROJECT_PLAN.md`. Mark completed steps with `[x]` in that file. To review progress later, open the updated ZIP from **Documentation → Troubleshooting & upgrades**. Study Planner, Classroom Quiz, and Content Publishing Desk offer interactive sample walkthroughs in the browser.

### AI Tools

The demos run in your browser. Leaving the demo clears your entries. Download a starter for local SQLite storage and optional generation with an installed Ollama model. All three work without a model or API key.

- [AI Resume Analyzer](resume-analyzer/guide.md) compares a resume against a job description and exports a writing report.
- [Chat with PDF (RAG)](pdf-chat/guide.md) retrieves passages from a text PDF and links each answer to its source pages.
- [Personal Assistant](personal-assistant/guide.md) turns plain English into a schedule you can review and checks for overlapping tasks.

### Other starters

- **Task Tracker** supports local use, Better Auth, and Docker Compose with authentication.
- **Grocery Management System** pairs a searchable Cedar & Stem storefront and barcode checkout with supplier purchase orders, partial multi-lot receiving, and expiry-aware inventory.
- **Retail E-commerce** pairs the Alder & Orbit storefront and shopping bag with private orders, reserved inventory, and a merchant fulfillment desk.
- **Employee Management System** links registered staff to a directory and routes leave approvals through reporting lines. Its balance journal records each approved deduction.
- **Study Planner** assigns dated study sessions and tracks planned and completed minutes each week.
- **CSV Data Review Workbench** imports a bounded CSV and flags missing and duplicate rows for review and cleanup.
- **Service Appointment Booking** lets staff publish availability and clients reserve or cancel their own slots.
- **Help Desk** includes article search and optional article-based Q&A.
- **Approval Requests** separates requester and reviewer workflows. Its generated README explains reviewer provisioning.
- **Supplier Quote Comparison** lets requesters compare supplier quotes and record a final selection with a rationale. Reviewers have read-only access.
- **Print Shop Job Tickets** lets dispatchers create tickets and record pickup. Operators claim jobs and mark them ready.
- **Translation Review Queue** lets contributors submit and revise translations. Reviewers leave feedback tied to the revision they reviewed.
- **Inventory Operations** includes a PostgreSQL stock ledger and atomic transfers.
- **Plant Care Rounds** lets coordinators schedule recurring care and caretakers log each dated task once.
- **Incident Response** includes a PostgreSQL incident timeline, roles, and response metrics.
- **Assignment Review** keeps student submissions private and gives reviewers a feedback queue.
- **Event Registration** handles limited capacity, cancellations, and FIFO waitlist promotion.
- **Equipment Lending** tracks checkouts, returns, availability, and overdue loans.
- **Volunteer Scheduling** lets coordinators publish shifts and track open positions.
- **Research Reading Library** tracks DOI references, reading stages, topics, and annotations.
- **Personal Budget Ledger** records income and expenses and groups monthly totals by category.
- **Grant Application Tracker** tracks grant deadlines, document readiness, and decisions.
- **Classroom Quiz** gives teachers a publishing workflow and learners private scored attempts.
- **Content Publishing Desk** keeps work in progress private and publishes approved article revisions.
- **Accessibility Remediation Board** groups duplicate findings and requires verification notes to close an issue.
- **Field Inspection Log** stores drafts and keeps the original checklist with each finalized report.
- **Dataset Labeling Queue** imports CSV rows by stable ID and exports the completed labels.
- **Conference Proposal Review** gives assigned reviewers anonymized proposals and records one review per assignment.
- **Procedure Acknowledgment** tracks which members have acknowledged the current procedure revision.
- **Recipe Scaling Notebook** scales ingredient quantities as exact fractions while preserving the original recipe.
- **Public Changelog** keeps release drafts editable and exposes published entries in a read-only feed.
- **Community Resource Directory** lets contributors submit entries and moderators approve them for public listing.
- **Volunteer Training Matrix** assigns courses to volunteers and tracks each volunteer’s own completion.

The catalog lists the supported configurations for each starter. Each ZIP contains setup instructions, a dependency lockfile, an environment sample, and a project manifest. Run `npm run site:build` to create the static catalog in `site-dist/`. The optional hosted workspace uses GitHub sign-in to save drafts and revision history across sessions. If a save fails, download the configured project and reviewed tasks directly from the browser. [Worker setup](docs/WORKER.md)

## Coding prompts and benchmark

On the Build page, find **Starter prompt** below the download controls. Select **Copy prompt** and paste it into your coding tool with the extracted project open. The prompt covers local setup and one workflow for the chosen starter. It appears automatically without any input, account, upload or model call.

Optional delivery planning is separate. In **My workspace**, expand **Project tasks** to add changes, review checks or export task instructions.

Each ZIP includes `AGENTS.md` with the project entry points, existing behavior, and verification commands. Review the remaining work to add focused prompts. Unreviewed brief text stays in the browser. The optional estimate counts the handoff text using `o200k_base`.

Use the Build page’s **Delivery plan** to set prerequisites and record acceptance check outcomes. The project ZIP records this progress in `PROJECT_PLAN.md` and `DELIVERY_PLAN.json`. Download a separate delivery plan when you only need to save the tasks and their results. Use **Open existing project** to restore it or continue from a resume checkpoint. The user’s verification notes stay in these local records. The separate handoff ZIP contains the reviewed task and any selected source context. [Delivery benchmark report](site/public/delivery-benchmark.json)

The benchmark reports six audience cases across Students, Hackathons, Independent Developers, and Small Teams. The focused and full-context inputs describe the same task and acceptance checks. The scratch input is reported separately.

The offline fixtures report a concise scratch prompt, the full starter context, and the focused handoff for the same requested outcome. See the [counts and verified prebuilt checks](site/public/benchmark-results.json). Run `npm run benchmark -- --check` to reproduce the counts or `node site/benchmark.mjs --inputs` for the exact source text used. These figures measure supplied input text. They exclude agent output, file reads, retries, and cost.

## Continue a project

Choose **Documentation → Troubleshooting & upgrades → Troubleshoot or upgrade a project** and open a local folder or ZIP. Try **Analyze project** after describing the next task. A browser worker parses eligible JS and TS files with Babel, highlights changed dependencies, and recommends up to one, two, or three excerpts in Minimal, Balanced, or Extended mode. Custom leaves the choices to you. Review every excerpt and the final token count. Static analysis cannot follow every runtime import or resolve arbitrary aliases. A file hit does not guarantee the exact lines you need.

Compare a second ZIP for a path-level snapshot diff. Save decisions in a portable v3 checkpoint. Prior v1 and v2 checkpoints remain readable. Recent project history stores only explicitly remembered configuration IDs in IndexedDB.

For trusted current exports, stop the app and run `npm run verify` on the host after setup. Review verification.json and import it under Verification. The report is self-reported, unsigned and scoped to the tracked files at run start. Inspect changes and record acceptance checks yourself. Do not run scripts from unknown archives.

[Context benchmark](site/public/context-benchmark.json) compares 50 synthetic tasks across three intent and budget settings with manually labeled file lists. Run `node site/context-benchmark.mjs` for input estimates and independent fixture checks. These checks do not evaluate an agent completing the changes.

## Reopen and upgrade a project

Use **Open existing project** to inspect a folder or ZIP locally. Versioned downloads record the baseline and file hashes so the builder can identify additions, removals, and edits. Trusted source versions support line previews. Retained fingerprint snapshots support file-level comparisons for exports from `b87175f` and `09793de`. Upgrade pilots cover `tracker-local` and `inventory-docker-auth` from v1.1, plus Study Planner, CSV Review, Equipment Lending and local Approval Requests from b34652b. Additional fingerprints cover be09228 and b34652b.

The resume editor exports a separate handoff ZIP with `AGENTS.md` and the selected task prompt. Choose and review optional excerpts or changed lines, and set an estimated input budget. Download a checkpoint to recover the task, setup progress, and references to selected files. Changed or missing files are flagged on restore. Reproduce ten scenarios with `npm run benchmark:resume -- --check`. [Resume benchmark report](site/public/resume-benchmark.json)

Before upgrading a running app, back up its database and copy the upgraded source into a separate checkout. The tracker can reuse the existing SQLite file. For Inventory Operations, rebuild against the existing PostgreSQL volume so startup can add the reorder threshold column and preserve the ledger, account sessions, and stock. Keep the pre-upgrade source and backup together.

## Working on the repository

Use one working branch per contributor. The maintainer works on `work/gururaj`. Each milestone opens a focused PR into protected `main` and uses a merge commit after Linux and Windows checks pass. After merging, switch to your working branch and run `git pull --ff-only origin main` before pushing or starting the next milestone. For overlapping work already in progress, merge `origin/main` into your branch and resolve conflicts there before requesting review.

## Run the tracker proof locally

Use Node **24.23.0** with npm and run these commands from the checkout root.

```sh
npm ci
npm run build
npm start
```

Open `http://127.0.0.1:3000`. Local mode binds to loopback and stores tasks in `data/tracker.sqlite`. Use a separate database file to try the authenticated variant. Copy `.env.example` to `.env`, set `TRACKER_MODE=authenticated`, set `DATABASE_PATH=data/authenticated.sqlite`, and set `BETTER_AUTH_SECRET` to a fresh random value. Generate one with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Restart and register from the tracker UI. Use `BETTER_AUTH_URL` to configure the exact browser origin if you change the port or deploy behind a proxy. An internet-facing deployment needs TLS and a proxy that preserves the configured public `Host` header. This slice has email/password accounts and no email delivery, identity verification, or recovery flow.

## Run in Docker

Set `BETTER_AUTH_SECRET` in your shell or `.env`, then run `docker compose up --build -d`. Open `http://127.0.0.1:3000` and register. Set `TRACKER_HOST_PORT` before starting if port 3000 is occupied. `docker compose down` leaves the database volume in place and `docker compose up -d` reuses it.

## Verify

```sh
npm run build
npm test
node --test tests/docker.test.mjs
```

The Docker test creates its own Compose project and random secret, checks two-account isolation, re-creates the container, verifies the account session and task survived, and removes its test resources.

Check the catalog and all 24 clean ZIP exports with Docker running:

```sh
npm run site:build
cd site
npx playwright install chromium
cd ..
npm run test:phase2
```

You can use an installed Chrome by setting `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` before the test. The suite checks browser downloads, the reopen and review flow, and runtime behavior from clean archives. The PostgreSQL variants use Docker for the database. Run `node --test site/project-import.test.mjs site/upgrade-runtime.test.mjs` for archive limits, comparison behavior, and both upgrade pilots. See the [Worker setup](docs/WORKER.md) for staging.

## Decisions

- The browser builder uses React, TypeScript, and Vite. The generated tracker uses Express 5, Better Auth, and Node's built-in SQLite. Express serves the compiled React UI and the API under one origin. Pins are in `.nvmrc`, `package-lock.json`, and the Docker base image digest. The app migration is versioned SQL. The pinned Better Auth version applies its own SQLite schema before the API starts.
- The platform repository and first-party starter code use MIT. The reference Open SaaS clone informed architectural and testing decisions. This slice contains original application source and uses package dependencies as declared in the lockfile. Keep dependency and bundled-code notices with any future distribution. Craft Anything remains an external tool.
- `catalog/schema.mjs` defines template and module contracts. `catalog/catalog.json` lists the starters and pins their tested SQLite and PostgreSQL configurations. The browser and tests use the same catalog resolver and file-map generator. `tests/benchmark-fixtures.json` records the reproducible benchmark cases.
- The optional workspace runs on Cloudflare Workers and D1. GitHub Pages provides an independent static copy of the builder. See [contributing](CONTRIBUTING.md), [security reporting](SECURITY.md), and [release and rollback](RELEASING.md).

## Studio 3.0 workflow

Start with Browse starters or import a local brief in Plan. Select a tested configuration, review the remaining requirements and download the starter. Extend local practice, construction or roadmap projects with a record diagram and joined tables. Download a time-boxed sprint plan for team assignments. In My workspace, explicitly save local versions and back them up before clearing browser storage.

All 74 starters have interactive samples. These resettable demos use simulated identities and disposable browser storage. Test the actual database and permissions in the exported app. Five coordinator starters use local SQLite for one operator. They do not offer public sign-up. The troubleshooting tools in Documentation support diagnosis from log categories and a focused handoff from selected files. Open a copy of your ZIP and keep a backup before merging upgrades.


Use **Compare token usage** in the footer to filter the synthetic context benchmark and inspect missed files. To compare real runs, download the blank CSV and follow the [measurement procedure](docs/USER_TRIALS.md). The file stays in your browser. A shorter prompt alone cannot establish total agent savings.

## Python collection

Use Browse Python starters in the catalog. Choose the project objective and one task, download and follow README.md in the extracted folder. Use Python 3.13 with a fresh environment per ZIP. Local tools are designed for trusted demonstration files on loopback.

- DemandLens uses Pandas, Plotly and scikit-learn for a seven-day evaluation and forecast.
- RouteWise uses OR-Tools for two capacity-limited vehicles. The offline plot uses relative coordinates. Only the optional Folium map requests external assets and tiles.
- DocumentForge uses Flask, pypdf, Pillow and ReportLab for local PDF assembly and embedded text. No OCR. Uploads may use temporary storage.
- Solar Yield Lab analyzes daily generation with Flask and DuckDB.

Dependency review from direct package metadata. FastAPI, DuckDB, Plotly and Folium use MIT. Pillow uses MIT-CMU. OR-Tools and python-multipart use Apache 2.0. Flask, Uvicorn, Pandas, scikit-learn, pypdf and ReportLab use BSD licenses. Archives contain installation instructions and version pins. Installed packages retain their own notices.
