# Studio 4 review guide

## View the latest work

Use Node 24.23.0. Install the locked dependencies with `npm ci`, `npm ci --prefix site` and `npm ci --prefix worker` if missing. From the repository root run `npm run preview:full` and open [the local site](http://127.0.0.1:4181/). The preview builds static assets, bundles the Worker locally using a Wrangler dry run, and starts Miniflare with temporary D1 storage. The banner shows the checkout revision at startup. Use a clean checkout and restart after edits.

The static GitHub Pages copy can build ZIPs without accounts. Cloudflare serves an independently released version with private APIs. Merging changes does not update either site.

## Try each role

1. Browse as a guest. Choose a starter, try its disposable demo and download a project. The brief stays on the device unless you explicitly save it to your account.
2. In [Log in](http://127.0.0.1:4181/login/) select **Try as developer**. Save a draft in Saved projects. Open the dashboard to review the next task, export its focused AI instructions, manage revisions, or explicitly merge local favorites. Task progress is self-reported. The estimates compare supplied inputs. They cannot establish actual agent usage.
3. Sign out or use a separate browser profile. Select **Try as contributor**, open Community and choose **Submit repository**. Use a real public MIT GitHub repository and its full lowercase commit SHA. See [the submission requirements](../CONTRIBUTING.md). The preview reads public GitHub metadata over the network. The submission stays in local D1. Avoid personal or private project information.
4. With **Try as maintainer**, open Community and **Review repositories**. Request changes or approve with a review note and a successful public GitHub Actions run ID at that exact commit. Review ownership, the workflow itself, licenses, sensitive files and an isolated installation before approval. A successful run alone does not guarantee safety. Reviewers cannot approve their own listings. Local publication only affects the running preview.
5. A guest can open an approved creator portfolio and request the ZIP from GitHub. Counts indicate requests. They do not measure successful installs. Suspension stops new requests through the directory. Public source remains on GitHub.

Sample sessions need no password and cannot grant access to hosted accounts. Closing the server resets the preview database. Browser-local drafts and favorites remain in the browser. Run `node site/workspace.staging.mjs http://127.0.0.1:4181/` from a second terminal for a disposable two-account, three-session smoke test.

## Account checks before any public release

[Worker setup](WORKER.md) covers provider credentials and callbacks. Use independent GitHub and Google applications for each environment. Enable only configured providers. Never paste client secrets into a brief, a tracked file or a chat. Confirm same-email linking from an existing authenticated account, cancelled sign-in, session revocation, user isolation and deletion on disposable test data. Keep the last login method connected. For real consent testing on a separately authorized staging environment, run `node site/workspace.staging.mjs https://STAGING_HOST/ Google` and repeat with GitHub. The user completes the provider consent windows. The automated fixtures do not test external consent.

## Load comparison

On December 14, 2026, local Chrome measured three anonymous page loads per viewport, then reloaded each page with the same browser cache. Each row shows medians in milliseconds. Run `npm run preview:measure` with the preview running. Append `-- --public` to include the existing public homepages. No sign-in or form submission is involved.

| Site | Width | Cold first byte | Cold load | Warm reload |
|---|---:|---:|---:|---:|
| Local preview | 1366 | 5 | 214 | 47 |
| Local preview | 390 | 4 | 230 | 53 |
| GitHub Pages | 1366 | 423 | 731 | 1089 |
| GitHub Pages | 390 | 1626 | 1983 | 916 |
| Cloudflare | 1366 | 1874 | 4419 | 979 |
| Cloudflare | 390 | 2230 | 6845 | 1913 |

These samples include network variation and separately released builds. They do not isolate the hosting provider as the cause or measure traffic capacity. The browser width simulates a small screen without throttling the CPU or network. The script also reports the largest paint observed shortly after load and cumulative layout shifts in that observation window. Recheck identical builds and regional network timings before making a hosting decision.
