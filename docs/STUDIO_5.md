# Studio 5

Use a dedicated Google Web application client with origin http://localhost:4182 and redirect URI http://localhost:4182/api/auth/callback/google. In testing mode add the intended test users. Save the downloaded client JSON as worker/.dev.vars.google.json (ignored by Git). For an optional separate local GitHub client use LOCAL_GITHUB_CLIENT_ID and LOCAL_GITHUB_CLIENT_SECRET with /api/auth/callback/github.

Run npm run preview:oauth from the repository root. Open http://localhost:4182/login/ and complete consent. Test cancellation, repeat login, save and reopen, explicit same-email provider linking, logout and deletion with disposable accounts. This preview uses isolated temporary D1 and has no sample login route. Restarting resets its database. Keep sample accounts separate at 127.0.0.1:4181.
