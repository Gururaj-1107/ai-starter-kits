# Starter Kits usability trials

Run six observed sessions before proposing a release. Cover Students, Hackathons, Independent Developers, and Small Teams. Use two extra participants from different audiences. Ask each person to use a fictional brief and sample data.

1. Build and preview the candidate locally. Prepare each machine with the Node version in `.nvmrc`. For a Compose trial, prepare Docker and download the required images before the clock starts.
2. Ask the participant to enter a brief, find and download a starter, run it from the ZIP instructions, and create a task with one acceptance check. Let them use the app and its docs without coaching.
3. Stop the timer when the starter runs and the participant can show an exported prompt containing one realistic remaining task and its acceptance check. If something blocks them, record the blocker and note any help given.
4. Count an independent completion within 15 minutes as a pass. Require five passes and fix recurring blockers before proposing staging. Repeat affected trials after fixes. Share anonymized results only.

| Trial | Audience | Starter | Time | Independent completion | Blocker or observation |
|---|---|---|---|---|---|
| 1 | Students | | | | |
| 2 | Hackathons | | | | |
| 3 | Independent Developers | | | | |
| 4 | Small Teams | | | | |
| 5 | | | | | |
| 6 | | | | | |

## Optional agent comparison

Run a scratch workspace and an exported starter in separate sessions with the same installed agent, model, tool access, and acceptance tests. Record the starter version and exact prompts. Use the agent's usage report to record input, output, and cached input where available. Count retries and record time and pass or fail for both runs. Compare usage for runs that satisfy the same checks. Keep these observations separate from the deterministic supplied-input benchmarks.
