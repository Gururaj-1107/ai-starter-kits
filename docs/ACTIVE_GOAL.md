# Interactive templates

Contributor branch work/vaidy combines e246bda (PR #31) and our AI tools, scores and homepage. Target 54 apps, 79 presets. Preserve the light homepage and seven highlights. Keep deployment separate.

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

## PR #31 handoff
Starting revision 7d86929, PR #30. Deliver 51 starters, 76 presets, team handoffs and upgrade evidence. Keep deployment separate.
## Evidence
Captured 62 original fingerprints and two additional runtime fixtures before changing composition.
Added six feature host pairs across both database stacks, five starters and 14 new combinations. Local clean installation covered each addition after fixing Docker feature packaging. Both new SQLite upgrade pilots preserve data. All 120 authored fit cases hit the top three.
Studio v2 includes scoped handoffs, team progress import, memory files, sample customization and health reporting. The 304 profile combinations passed locally. The 32 context fixtures measured 88.5% median estimated input reduction and 100% expected file coverage. D1 dry-run integration and six Worker scenarios passed.
## Next
Read the latest merge commit and PR checks before resuming. Confirm protected Windows and Linux gates on the reviewed head. Once merged, the next product evidence is the six observed sessions in USER_TRIALS.md. Keep deployment separate.
## Blockers
Six observed sessions still needed for real user evidence. Leave draft PR #28 separate.
