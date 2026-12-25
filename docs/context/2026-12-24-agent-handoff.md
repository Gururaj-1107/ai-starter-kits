# Starter Kits agent handoff

## Working location and Git state

- Worktree: `C:\staterkitv1-pro`
- Repository: `https://github.com/Gururaj-1107/ai-starter-kits.git`
- Active branch: `work/vaidy`
- Latest pushed commit: `48863d3 Align community downloads and repository browsing on desktop and mobile`
- The owner works on `work/vaidy`. Do not work directly on `main`, do not force-push, and do not publish or deploy without explicit direction.
- The local preview uses port `4181` and is currently available at `http://127.0.0.1:4181/`.
- The current worktree has one unstaged change in `site/site.css`. It adds small hover, active, link, and panel transitions. Preserve it unless the owner asks to change it.

## Project purpose

Starter Kits is a browser-first platform for students, hackathon teams, and developers to discover complete, working full-stack starter applications. A visitor can inspect a starter, run an interactive in-browser demo, download a verified ZIP, read setup instructions, and hand an agent only the remaining work. Anonymous discovery, composition, diagnostics, and ZIP export are core paths. Login is needed for saved cloud projects and contributor or maintainer actions.

The platform is intended to host original, useful applications with source code, backend services, database migrations, sample data, tests, Docker or local setup instructions, and an MIT license. It has a first-party catalog plus a Community area for reviewed external templates and public GitHub repository submissions.

## Current product areas

- Landing page with the Starter Kits introduction and catalog call-to-action.
- Catalog with search, genre, audience, domain, workflow, stack, deployment, setup difficulty, and capability filters.
- Starter detail pages with the interactive preview, quality score, first workflow, configuration summary, setup and download controls.
- Full-screen screenshot viewer shared by starter pages. It fits the entire screenshot, supports 2x zoom, closes with the X button, Escape, or backdrop click, and restores focus.
- Interactive demos at `/demo/?starter=<starter-id>`. Demos use sample data, reset controls, role switches where relevant, and domain-specific UI.
- Project Architect at `/plan/`. It remains a direct route but was removed from the primary header navigation. It accepts a browser-only project brief and prepares a reviewed plan and remaining tasks.
- Build and configuration pages at `/build/?configuration=<configuration-id>`.
- Compare page at `/compare/` for matching and comparing configurations.
- Saved workspace at `/saved/`, dashboard at `/dashboard/`, login at `/login/`, open-project at `/open/`, and documentation at `/docs/`.
- Community at `/community/`. It contains reviewed downloads, repository listings, creator portfolios, submission flows, maintainer review, and quality scores.
- Real Google and GitHub OAuth flows are separate from local sample-account sessions. The local full preview may show sample account options and provider setup messages.

## Primary navigation

The shared header currently contains `Catalog`, `Community`, and `Documentation`. It also contains theme control, `My workspace`, and `Log in` or the signed-in account menu. `Start a project` was intentionally removed from the main navigation and remains available at `/plan/`.

## First-party starter collection

The current catalog reports 74 React starters with 123 presets plus 5 independent full-stack kits, for 79 total starters. Catalog metadata is in `catalog/catalog.json`. Configuration composition and validation are handled by the files in `catalog/`.

Important domain starters include Grocery Management System, Retail E-commerce, Employee Management System, Real-time Team Chat, AI Resume Analyzer, Chat with PDF (RAG), Personal Assistant, Study Planner, Supplier Quote Comparison, Task Tracker, Help Desk, Solar Yield Lab, Charge Queue, DemandLens, and DocumentForge. The catalog contains many more first-party apps. Do not assume the visible examples are the complete list.

Representative source directories include `grocery/`, `retail/`, `employees/`, `chat/`, `resume-analyzer/`, `pdf-chat/`, `personal-assistant/`, `study-planner/`, `supplier-quotes/`, `tracker/`, `help-desk/`, `appointments/`, `demand/` under `kits/`, and `forge/` under `kits/`.

Most React starters follow this shape:

```text
<starter>/
  client.tsx or workspace.tsx
  server.mjs
  demo.sql when sample data is needed
  migrations/*.sql
  style.css or domain-specific CSS
  optional workflow, chatbot, or helper modules
```

Independent kits are described by `kits/catalog.mjs` and exported by `kits/export.mjs`. They include the Java and Python applications under `kits/`.

## Important directory map

```text
C:\staterkitv1-pro\
├─ site/                         React/Vite browser application
│  ├─ main.jsx                  route shell and page orchestration
│  ├─ routes.mjs                route parsing and URL generation
│  ├─ page-shell.jsx            shared header and account menu
│  ├─ catalog-view.tsx          catalog filters and starter gallery
│  ├─ catalog-gallery.css       catalog cards, thumbnails, rating stars
│  ├─ starter-page.jsx          starter detail page
│  ├─ stack-kit.jsx             configuration preview and stack summary
│  ├─ screenshot-preview.jsx    screenshot viewer and zoom behavior
│  ├─ community.jsx             Community uploads, listings, creator pages
│  ├─ community-card.jsx        catalog-style Community card
│  ├─ repositories.jsx          public GitHub repository workflow
│  ├─ community.css             Community page and card styling
│  ├─ night.css                 dark-mode overrides
│  ├─ site.css                  global layout, controls, transitions
│  ├─ plan.jsx                  Project Architect
│  ├─ plan.css                  Project Architect and repository styles
│  ├─ demo components and styles for interactive starters
│  └─ browser.test.mjs          browser and responsive regression tests
├─ catalog/                     catalog schema, composition, quality, prompts, exports
├─ community/                   Community contract, review, quality rubric, curated metadata
├─ worker/                      Cloudflare Worker, D1 routes, OAuth preview, repository API
│  ├─ oauth-preview.mjs         full local preview launcher
│  ├─ community-preview.mjs     Community preview helper
│  ├─ repositories.mjs          GitHub repository listing and review API
│  ├─ community.mjs              Community upload and listing API
│  ├─ projects.mjs              saved projects API
│  ├─ index.mjs                 Worker entry point
│  └─ migrations/*.sql          D1 schema migrations
├─ kits/                        independent Python and Java kits
├─ grocery/, retail/, employees/, chat/, ...
│                                first-party app source modules
├─ docs/                        architecture, deployment, product and release notes
│  └─ context/                  chronological handoff notes
├─ tests/                       root and starter integration tests
├─ site/public/previews/        catalog preview screenshots
├─ site/public/community/       reviewed Community ZIP archives
├─ CONTEXT.md                   latest context pointer and recovery notes
├─ PROJECT_CONTEXT.md           project boundaries, release rules, and history
├─ AGENTS.md                    contributor instructions
└─ .nvmrc                      Node.js 24.23.0
```

## Community behavior

Community reviewed downloads come from `community/curated.json` and archives under `site/public/community/`. The current curated example is Appointment Booking. Its preview is `site/public/previews/appointments.png` and its ZIP is `site/public/community/appointment-booking-example-1.0.0.zip`.

Community cards now use the same visual gallery language as Catalog. A reviewed download shows its screenshot, title, quality star rating, version and license, description, Download ZIP button, and expandable SHA-256 checksum. Repository cards use the reviewed GitHub screenshot at the commit SHA. The Community repository panel has a responsive aligned layout with a clear empty-state message.

Community submissions use GitHub repository commits. Maintainers review ownership, notices, tests, setup, dependencies, screenshots, and the quality rubric before publishing. Direct upload behavior is disabled in the default repository preview. A published listing can have a creator portfolio and a stable shareable link.

## Quality scores

Quality scores are calculated from the 14-factor rubric in `docs/TEMPLATE_QUALITY.md` and `community/quality.mjs`. The catalog scorecards are in `catalog/quality-scorecards.json`. The UI shows a final score and thumbnail star rating. Avoid adding long per-factor explanations to the main browsing cards unless explicitly requested.

## Authentication and local sessions

The app supports Google and GitHub authentication through Better Auth in the Worker. Real provider consent needs dedicated local or staging OAuth clients. The full local preview also has temporary sample sessions for user, admin, developer, contributor, and maintainer paths depending on the page. Do not treat sample sessions or fixtures as proof that real OAuth consent works.

Keep credentials, provider JSON, `.env` values, logs containing secrets, and user data out of tracked files and context notes.

## Build and verification commands

Use Node.js `24.23.0` from `.nvmrc`.

```powershell
cd C:\staterkitv1-pro
npm ci
cd site; npm ci; cd ..
cd worker; npm ci; cd ..

npm test
npm run site:build
npm run test:phase2
npm run test:increments
npm run test:demos
npm run benchmark -- --check
node --test worker/projects.test.mjs
node --test worker/community.test.mjs
node catalog/context-check.mjs
```

Start the live local preview with:

```powershell
npm run preview:full
```

Open `http://127.0.0.1:4181/`. The preview runs a dry-run Worker plus the built site and uses disposable local data. Restarting it resets temporary sample data. The OAuth-specific preview is separate and uses port 4182 when configured.

## Recent completed changes

- `32baeb9` fixed the starter screenshot viewer so screenshots fit the viewport and remain usable with zoom and close controls.
- `8ff2cd8` removed `Start a project` from shared navigation while keeping `/plan/` available.
- `389a295` changed Community downloads and repository listings to catalog-style visual cards.
- `48863d3` aligned Community download and repository layouts across desktop and mobile and improved empty states.

## Current known state

- The current worktree has an unstaged `site/site.css` transition change. Inspect it before editing or committing.
- The local preview should stay running after a completed work cycle.
- Public production Worker and GitHub Pages deployments must not be claimed from a local preview.
- The older planning and release documents contain historical Studio 3, Studio 4, and Studio 5 notes. Read the latest relevant `docs/context/*.md` handoff plus `docs/COMPLETION_MATRIX.md` before changing a subsystem.
- The current Community layout was verified at 320, 390, 768, and 1440 pixels. Community gallery, repository submission, and admin review checks passed.

## Recommended startup sequence for the next agent

1. `cd C:\staterkitv1-pro`
2. Read `AGENTS.md`, `CONTEXT.md`, `PROJECT_CONTEXT.md`, `docs/ACTIVE_GOAL.md`, `docs/ENGINEERING_CONTEXT.md`, and the latest `docs/context` handoff.
3. Run `git status -sb`, `git log -1 --oneline`, and `git fetch origin`.
4. Inspect any unstaged work before editing.
5. Make changes on `work/vaidy` and preserve the contributor branch workflow.
6. Run the smallest relevant test set, then `npm run site:build`.
7. Run `node catalog/context-check.mjs` and update `docs/context/` plus `CONTEXT.md` for a meaningful cycle.
8. Start or refresh `npm run preview:full`, verify `/` and `/login/`, and provide the loopback link.
