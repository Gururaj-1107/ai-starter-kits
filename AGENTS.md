# Starter Kits contributor context

- Start with `PROJECT_CONTEXT.md` then read `docs/ACTIVE_GOAL.md` and the relevant section of `docs/ENGINEERING_CONTEXT.md`. Keep it current during long work.
- Read `docs/ARCHITECTURE.md` for module boundaries and `docs/WORKER.md` for deployment. Work inside this repository and leave the upstream reference clone read-only.
- Use the Node version in `.nvmrc`. Run `npm test`, `npm run site:build`, `npm run test:phase2`, and `npm run benchmark -- --check` for changes to the builder or starter outputs. Run `node --test worker/projects.test.mjs` for workspace changes.
- Keep anonymous composition and briefs in the browser. Persist drafts only after an explicit save. Never copy credentials into tracked files, screenshots, or the handoff.
