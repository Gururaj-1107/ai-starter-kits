# Release and rollback

GitHub Pages serves the tested static build from `site-dist/`. The `Publish website` workflow is manually dispatched from `main` and uses the `github-pages` environment. Pull requests run the read-only `Quality` workflow.

1. Confirm the `Linux integration` and `Windows exports` checks passed for the release commit.
2. Verify the production build and both download paths with the browser test. Confirm the offline benchmark report reproduces.
3. Dispatch `Publish website` on `main`. Set `revision` to the exact verified commit or an approved tag reachable from `main`.
4. Open the public HTTPS URL without signing in. Verify both starter download paths and the benchmark. Create the corresponding GitHub release and link it to the site.

If a release regresses, re-run `Publish website` with the previous verified release tag and repeat the public smoke test. The first publication has no previous production version. Use the verified release tag as the recovery point for subsequent releases.

To test the deployed site, set `PUBLIC_SITE_URL` to its base URL, then run `node --test site/browser.test.mjs`. When using a system Chrome, also set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome`.
