# Release and rollback

GitHub Pages serves the tested static build from `site-dist/`. The `Publish website` workflow is manually dispatched from `main` and uses the `github-pages` environment. Pull requests run the read-only `Quality` workflow.

1. Confirm the `Linux integration` and `Windows exports` checks passed for the release commit.
2. Verify the production build and all three starter download paths with the browser test. Confirm the offline benchmark report reproduces.
3. Dispatch `Publish website` on `main`. Set `revision` to the exact verified commit or an approved tag reachable from `main`.
4. Open the public HTTPS URL without signing in. Verify all three download paths and the benchmark. Start a fresh Approval Requests ZIP and follow its reviewer provisioning steps before creating the GitHub release.

If a release regresses, re-run `Publish website` with the previous verified tag and repeat the public smoke test. Previous releases keep their own browser tests and benchmark report. `v0.1.0` is the recovery point for `v0.2.0`.

To test the deployed site, set `PUBLIC_SITE_URL` to its base URL, then run `node --test site/browser.test.mjs`. When using a system Chrome, also set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome`.
