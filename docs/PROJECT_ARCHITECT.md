# Project Architect

Open **Start a project** or visit `/plan/`. Try the study example. Select the recommended Study Planner. The combination includes a calendar and CSV reporting. Leave the printable view as a build task, enter its acceptance check and inspect the files. Choose an agent and download a project. After extracting, start with PROJECT_PLAN.md.

## How decisions travel

- A typed brief stays in the current tab. The plan carries the rows, people, roles, setup constraints and customization that you review. Remove sensitive text from those fields before downloading or saving. The catalog uses deterministic phrase matches. Split compound requests, correct false matches with **Build this** and resolve conflicting setup constraints explicitly.
- Import a version 1 blueprint JSON file up to 24 KiB. A plan can include 24 rows and up to eight active tasks. Clarifications, optional unmatched work and overflow remain visible in the plan. A task can depend on the previous build task. Imported plans must resolve against this catalog. A blueprint regenerates a starter and cannot recover edited code. Keep your actual project ZIP.
- The project includes BLUEPRINT.json, BLUEPRINT.md, ARCHITECTURE.md, IMPLEMENTATION_PLAN.md and one agent guide. The static map extracts literal routes and SQL tables. It may omit dynamically registered behavior. All starters support title and package metadata. Theme presets apply to the four new starters and three feature hosts.
- Agent instruction paths follow the guides for [Codex](https://developers.openai.com/codex/guides/agents-md/), [Claude Code](https://code.claude.com/docs/en/memory), [Cursor](https://cursor.com/docs/context/rules) and [GitHub Copilot](https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot). Check the guide and selected prompt before using an agent.
- **Continue project** compares the local ZIP to trusted source hashes. Project metadata changes and visual customization count as edits. The plan shows tasks associated with changed files. Only your verification can establish that the changes meet their acceptance checks.
- **Take blueprint to workspace** prepares an optional draft for the existing account service. Choose Save there to persist it. On a static host download JSON instead. Each version is subject to the existing 32 KiB draft request limit. The Worker uses the same versioned draft schema and validates the configuration. Migration 0006 adds SQL consistency checks to the existing table. Apply it only during a separately authorized deployment.

## Comparing input and actual usage

The handoff preview counts supplied guide and prompt text in o200k_base. The context benchmark uses manually selected target files and independent fixture implementations. Run `node site/context-benchmark.mjs` from the product root. The 500-entry lookup is a synthetic timing sample. The fit test uses 60 authored examples and includes known keywords.

Under **Compare recorded agent usage**, import a JSON array or the simple CSV format shown in the page. Use one scratch and one starter run per pair with identical task, agent, model, environment and acceptance checks. Enter successful runs and numeric reported input and output counts. CSV fields cannot contain commas. JSON uses boolean passed and numeric input and output. Charts or estimates cannot substitute for observed runs. The combined change compares summed reported tokens across valid pairs. Keep failed attempts in the experiment record, and report failures separately to avoid bias.

## Starter scope

Practice tracks attempts without executing solutions. Construction uses whole cents for material expenses. Recruitment limits reviewers to assigned applicants. Restaurant supports one active order per table, records settlement manually and reports UTC daily totals. It has no payment provider. The two team starters run on a local Docker network. Use demo data for evaluation.

## Project Studio update

The planner accepts earlier JSON and now exports version 2. Twelve starters have editable header typography, accent, example records and guide labels. Use Undo, Redo or Reset style on the customization step. The example records are presentation data. The built-in sample command remains the way to add database fixtures.

Assign one contributor and responsibility per build task. Export a separate task ZIP for each contributor. It contains a prompt, guide, GitHub issue text and progress form. Share the project source separately. Export progress before leaving the review page. Reopen the same plan, import progress, inspect conflicts and explicitly accept or discard the results. The file must match that exact project plan and task owner. The reports are self-reported. No GitHub issue or notification is sent.

Each project contains PROJECT_MEMORY.md, DECISIONS.md, NEXT_TASK.md and CONTEXT_MANIFEST.json. On a fresh agent session follow the selected guide and check the local source before marking tasks complete. In Continue project use Verification and project health to compare environment declarations, inspect migration and dependency changes, and download a portable report. Preserve a backup before trying an upgrade.

### New starters

- Campus Placement Portal uses a ten-point GPA and freezes profile edits after application.
- Freelance Client Workspace records invoice balances in cents and settlement manually.
- Warehouse Management System logs stock deltas and records both sides of a transfer in one transaction.
- Hackathon Submission Hub exposes only published projects through the public showcase JSON route. Approval locks further revisions.
- Personal Learning Roadmap keeps skill dependencies and weekly review dates in local SQLite.

The 200 recommendation fixtures use known vocabulary. The 50 synthetic context fixtures include 34 structural file checks. Estimate results describe supplied text only. Record failed trials separately.

## Saved records
Enable saved records on a supported starter to add owner-scoped tables on PostgreSQL or local SQLite tables. The panel has configurable fields, statuses, columns, sample data and search. The host app keeps its built-in domain tables. Open the records panel after startup and use Load examples once. Reload the panel after a sign-in change.

Practice, Construction and Learning Roadmap can also add up to three linked entities. Select a parent and review the generated routes, request shapes and SQL. Read access follows the starter, and create, update and delete controls configure which write endpoints exist. Back up data before changing a previously used schema. The designer only creates tables. It does not migrate existing records to changed field definitions.

## Continue a task
Choose the task intent, scope and estimated input budget. Name a function in the task to select its source. Compare checkpoints against the opened project to review stale selections. Recheck the imported verification results before updating the verification summary. The estimate excludes tools, retries and agent output.

On each of the 17 supported hosts, Rename starter labels and actions changes native interface copy while leaving route names and stored data intact. The records panel supports additional fields and owner-scoped sample data. For deployment keep schema changes additive.
