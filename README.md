# Starter Kits

Starter Kits is a browser-first catalog for working full-stack projects. Enter a brief, browse the recommendations, choose a compatible configuration, and download a ZIP. The editor keeps the brief in the current tab and builds the archive locally.

[Open the website](https://gururaj-1107.github.io/ai-starter-kits/) · [Releases](https://github.com/Gururaj-1107/ai-starter-kits/releases) · [Portfolio walkthrough](docs/PORTFOLIO.md) · [Architecture](docs/ARCHITECTURE.md)

## Run the catalog

Use Node **24.23.0** and run these commands from `product/`:

```sh
npm ci
cd site
npm ci
cd ..
npm run site:dev
```

The Task Tracker supports local use, local Better Auth, or Docker Compose with authentication. The Help Desk supports local article search, local search with Q&A, or Docker Compose with Q&A. Approval Requests supports local Node.js or Docker Compose with authenticated requester and reviewer workflows. Its generated README shows operators how to provision reviewers by account ID. Each ZIP contains its own setup instructions, dependency lockfile, environment sample, and project manifest. Build the static catalog with `npm run site:build`. The output is in `site-dist/`.

## AI handoff and benchmark

Each ZIP includes `AGENTS.md` with the project entry points, existing behavior, and verification commands. Review the remaining work to add focused prompts. Unreviewed brief text stays in the browser. The optional estimate counts the handoff text using `o200k_base`.

The six offline fixtures report a concise scratch prompt, the full starter context, and the focused handoff for the same requested outcome. See the [counts and verified prebuilt checks](site/public/benchmark-results.json). Run `npm run benchmark -- --check` to reproduce the counts or `node site/benchmark.mjs --inputs` for the exact source text used. These figures measure supplied input text. They exclude agent output, file reads, retries, and cost.

## Run the tracker proof locally

Use Node **24.23.0** with npm. From this directory run:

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

Check the catalog and all twelve clean ZIP exports with Docker running:

```sh
npm run site:build
cd site
npx playwright install chromium
cd ..
npm run test:phase2
```

You can use an installed Chrome instead by setting `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` before the test. This also exercises the Approval Requests interface through requester and reviewer sessions. The suite checks all five browser download journeys and runtime behavior from clean archives. The PostgreSQL variants use Docker for the database. Run `node --test worker/projects.test.mjs` for saved-project API invariants, and see the [Worker setup](docs/WORKER.md) for staging.

## Decisions

- The release platform will be a browser-first React, TypeScript, and Vite site. The generated tracker uses an Express 5 API, Better Auth, and Node's built-in SQLite. Express serves the compiled React UI and the API under one origin. Pins are in `.nvmrc`, `package-lock.json`, and the Docker base image digest. The app migration is versioned SQL. The pinned Better Auth version applies its own SQLite schema before the API starts.
- The platform repository and first-party starter code use MIT. The reference Open SaaS clone informed architectural and testing decisions. This slice contains original application source and uses package dependencies as declared in the lockfile. Keep dependency and bundled-code notices with any future distribution. Craft Anything remains an external tool.
- `catalog/schema.mjs` defines template and module contracts. `catalog/catalog.json` pins twelve configurations across SQLite and PostgreSQL. The browser and tests use the same catalog resolver and file-map generator. `tests/benchmark-fixtures.json` records the reproducible benchmark cases.
- The public site uses GitHub Pages, the planned static-host fallback. See [contributing](CONTRIBUTING.md), [security reporting](SECURITY.md), and [release and rollback](RELEASING.md).
