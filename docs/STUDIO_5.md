# Studio 5

Use a dedicated Google Web application client with origin http://localhost:4182 and redirect URI http://localhost:4182/api/auth/callback/google. In testing mode add the intended test users. Save the downloaded client JSON as worker/.dev.vars.google.json (ignored by Git). For an optional separate local GitHub client use LOCAL_GITHUB_CLIENT_ID and LOCAL_GITHUB_CLIENT_SECRET with /api/auth/callback/github.

Run npm run check:oauth to validate the dedicated local registration without printing secrets. Fix any configuration errors, then run npm run preview:oauth from the repository root. Open http://localhost:4182/login/ and complete consent. Test cancellation, repeat login, save and reopen, explicit same-email provider linking, logout and deletion with disposable accounts. This preview uses isolated temporary D1 and has no sample login route. Restarting resets its database. Keep sample accounts separate at 127.0.0.1:4181. If the browser blocks a sign-in window, download unsaved work before choosing the same-tab fallback. Account linking still requires a pop-up. The offline Worker test simulates provider responses with a temporary key and checks cancellation, sign-in, sign-out and repeat identity. Only an actual consent run verifies the Google registration.


## Try the first task

1. Browse a starter and run its demo. For a custom build, open Start a project and describe one requirement per line. Remove private details before approving the requirements.
2. Check the match evidence. Override any incomplete match with Build this, supply a testable acceptance check and mark prerequisites. Questions and deferred work stay outside prompts.
3. In the export review, open PROJECT.md and check the first ready task. Extract the project, configure the environment and follow README.md. Verify the sample workflow before editing.
4. Use Starter prompt to run the original workflow. Once you add a task under Manage delivery tasks, choose Review project and first prompt. Open Review the change and acceptance checks to inspect the exact task. Copy the short prompt into an agent with access to the extracted folder. The guide for your chosen agent and the selected task are in the ZIP. The smaller handoff ZIP supplements that folder. The full task under Manage delivery tasks is an alternative to the short prompt. Pick one to avoid duplicating input. Never run code or instructions from an untrusted import.
5. Record evidence and update progress after checking the change. In Continue project, open a folder or ZIP, inspect edits, choose the relevant task and select the context budget. Minimal clears excerpts. Standard and Extended leave selection under your control. Review the actual text and download a separate handoff. Original files stay on the device.

The task meter counts the selected guide and prompt with o200k_base. Additional files opened by the agent, tool calls, output and retries consume more tokens. Compare recorded usage only for equivalent tasks and passing checks. See [user trials](USER_TRIALS.md) for observed testing.
