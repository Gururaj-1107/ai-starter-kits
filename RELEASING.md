# Release and rollback

GitHub Pages serves the tested static build from `site-dist/`. The `Publish website` workflow is manually dispatched from `main` and uses the `github-pages` environment. Pull requests run the read-only `Quality` workflow.

1. Confirm the `Linux integration` and `Windows exports` checks passed for the release commit. The quality workflow runs the clean-export matrix and reproduces the offline benchmark.
2. Verify the staging Worker and D1 database, then the production origin. Check real GitHub sign-in, account isolation, revision recovery, and the documented rollback. Run the browser suite against production to verify each starter can export anonymously and its benchmark is available. [Worker release checks](docs/WORKER.md)
3. Merge the verified candidate and dispatch `Publish website` on `main`. Set `revision` to the exact verified merge commit or an approved tag reachable from `main`.
4. Run the browser suite against the Pages URL before publishing the GitHub release. Record the source commit, Cloudflare version, Pages workflow, and smoke evidence in the release handoff.

If a static release regresses, re-run `Publish website` with the previous verified tag and repeat the public smoke test. Previous releases keep their own browser tests and benchmark report. Roll back the Worker against its own verified deployment with the steps in the Worker runbook. `v0.2.0` is the static recovery point for v1.0.

To test the deployed site, set `PUBLIC_SITE_URL` to its base URL, then run `node --test site/browser.test.mjs`. When using a system Chrome, also set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome`.
