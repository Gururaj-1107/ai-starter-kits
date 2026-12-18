# Google sign-in | 16 December 2026

Login and Saved projects show Google separately above the [User and Admin sample accounts](2026-12-16-user-admin.md). In a sample preview without a configured OAuth listener, Google appears disabled with a short explanation. The separate OAuth workspace link remains available when configured.

The site build, two project tests and seven focused browser and OAuth tests passed. The sign-in tests simulate Google. This checkout lacks the dedicated local registration. Follow [the local consent guide](../ACCOUNT_RELEASE.md), run npm run check:oauth and restart preview:full before testing actual Google consent. No production changes. Keep the separate site/site.css edits out of this change.
