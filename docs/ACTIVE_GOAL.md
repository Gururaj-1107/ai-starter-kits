# Project Architect

The contributor branch `work/vaidy` includes `main` through PR #30 (7d86929). Keep the teammate merge and deployment separate. Recheck Git status, remote branches, open PRs and Linux and Windows checks on the reviewed head.

## Homepage gallery and walkthrough

Keep the opening actions focused on browsing starters and seeing the walkthrough. Use the header to start or continue a project and the catalog to enter a brief. The gallery starts with Retail and cycles through seven live demos using the arrows or a horizontal swipe. Clicking the center preview opens that demo in the same tab. Configure starter uses the selected project's default configuration.

Open `/#overview-heading` to try the Grocery walkthrough. While the preview is at least half visible, scroll over either column to move between steps. A new gesture beyond either end scrolls the page. Keep the three step buttons, automatic rotation and reduced-motion behavior. The preview images in `site/public/showcase/` come from the Commerce catalog, the live Grocery demo and the Grocery configuration page. Run `node --test --test-name-pattern="homepage|walkthrough handles the wheel" site/browser.test.mjs` after building the site.

## Project Architect checks

- PR #30 provided 46 starters and 62 declared configurations. Recruitment and Restaurant use PostgreSQL, Practice and Construction use local SQLite. Nine feature presets cover three compatible host pairs.
- Exercise /plan/ with the built-in study example. Export a theme, reopen the ZIP in Continue project, and import a standalone JSON blueprint. Optional saves reuse project versions. Keep raw briefs, source and usage reports local.
- Local development checks covered the 13 new clean exports, a customized export, blueprint import, D1 ownership and restoration, previous SQLite and Postgres upgrade pilots, and all five benchmark reports. Use the PR checks for final evidence. A frozen set of 60 authored briefs tests top-three fit. Sixteen synthetic context scenarios compare estimated input only.
- Six observed user sessions remain outstanding. Follow USER_TRIALS.md, including a return to an edited project. No observed customer savings have been established. Publish only on separate authorization. No production migration has been applied by this work.

## Template quality scores

- Scorecards cover all 49 default starter configurations, the repository-reviewed ZIP, and maintainer-approved Community revisions. The site shows the final score only. Review evidence, ratings, and coverage using [TEMPLATE_QUALITY.md](TEMPLATE_QUALITY.md).
- The original 39 static reviews are joined by 11 new starter reviews. Changes to existing default exports were checked against historical file hashes. The Worker tests cover atomic approval, current and historical scores, unlisting, and a checksum-bound legacy backfill.
- Before the hosted rollout, apply D1 migration `0005_community_quality.sql`, rehearse approval and legacy backfill on staging, and check existing published Community templates for missing scorecards. Follow the release process in [WORKER.md](WORKER.md).

## AI templates on work/vaidy

- Open `/catalog/?genre=AI+Tools` or use `/demo/?starter=` with `resume-analyzer`, `pdf-chat` or `personal-assistant`. Demos have temporary memory only. Use sample data in tests and screenshots.
- Downloads share the loopback API and SQLite storage in `ai-workspace/`. Ollama is opt-in via `OLLAMA_MODEL`. Tests exercise a model fixture. A real local model still needs a manual acceptance pass. PDFs need selectable text.
- Local checks covered all three fresh AI installs, all 13 new PR #30 exports, Chrome PDF imports and page citations, planner questions, browser ZIP downloads, catalog and feature validation, benchmark checks, and all 50 static scorecards. Run the full CI matrix on the reviewed head before merging.
