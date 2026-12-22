# Starter Kits usability trials

Choose with Confidence trial status is **pending**. The browser tests and brief evaluation are automated. The six observed sessions below are a separate release gate.

Run six observed sessions before proposing a release. Cover Students, Hackathons, Independent Developers, and Small Teams. Use two extra participants from different audiences. Ask each person to use a fictional brief and sample data.

1. Build and preview the candidate locally. Prepare each machine with the Node version in `.nvmrc`. For a Compose trial, prepare Docker and download the required images before the clock starts.
2. Ask the participant to find and download a starter from a fictional project idea, run it from the ZIP instructions, and export one task with an acceptance check. Let them choose between browsing and entering a brief. Observe whether the fit report, comparison, or walkthrough helps them decide without coaching.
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

Run `npm run test:increments` with the pinned Node version and Playwright to reproduce two local examples. Each test extracts and builds a starter ZIP with a small reviewed change, runs a standalone reference from scratch, and applies the same browser checks to both. The reference implementations exercise the requested increment on synthetic inputs. Their scope is limited to the checked behaviors.

| Case | Shared acceptance checks |
|---|---|
| Study Planner print view | Print the chosen week and its totals, omit the following week and interactive controls. |
| CSV Review row search | Search cells without case sensitivity, combine search with flagged-only results, and keep the cleaned CSV independent of the screen filter. |

Use `node site/benchmark.mjs --inputs` for the exact input texts. The matching report cases are `study-week-print` and `csv-column-search`. The scratch prompt counts describe the requested outcome from an empty workspace. The passing local examples do not measure any agent's token usage.

Run a scratch workspace and an exported starter in separate sessions with the same installed agent, model, tool access, and acceptance tests. Record the starter version and exact prompts. Use the agent's usage report to record input, output, and cached input where available. Count retries and record time and pass or fail for both runs. Compare usage for runs that satisfy the same checks. Keep these observations separate from the deterministic supplied-input benchmarks.

## Session worksheet
Open Usability sessions in the footer in a separate tab. Obtain consent, then record two sessions with each audience. Use a fictional idea and no identifying data. Use a stopwatch for discovery, setup, customization, export and resumption. Include the time to reopen the project and identify the next task. Record the first blocker even if coaching helps the participant finish.

Only observed sessions count toward the study. The local worksheet defaults to Simulation. The extended flow counts independent sessions that finish all five stages within 900 seconds. Download the anonymous JSON before closing the worksheet. Voluntary token totals describe one session and cannot demonstrate savings. See the matched trial procedure above.


## Four-mode comparison

Use the footer link **Compare token usage**. The benchmark viewer covers 50 labeled tasks at 4,000 tokens, with debugging and refactoring variants at 3,000 and 2,000. Intent and budget change together. A filtered difference cannot isolate the effect of budget. Coverage is the fraction of expected file references selected. Reduction is the median of per-case percentage reductions in estimated input against the eligible project text. Review missing files before choosing a smaller budget.

For agent measurements, use **Download blank worksheet**. Make five independent runs per task, with a clean workspace and no shared chat history. Keep task, agent, model, environment, tools and acceptance checks fixed. Use the same starter version across the last four modes.

1. Start **scratch** with an empty project and describe the full outcome.
2. Give **starter** the exported foundation and the remaining requirements.
3. Give **optimized** the same foundation and the focused handoff.
4. For **continued**, pause at a recorded intermediate step and resume from its checkpoint. Include both sessions in the totals.

5. For **repair**, use the same starter and outcome. Introduce the documented failing check in a disposable project and include the recovery work in totals. Report the extra failure scenario alongside the results. Earlier four-mode worksheets are still accepted separately.

Enter actual reported input including cached tokens, output, the cached subset if available, retries and elapsed seconds. Use a new pair ID per repetition. Record all attempts including failures in the original study log. The viewer accepts only complete groups with all included modes passing. Report failure counts alongside any comparison to avoid hiding failures. Percentage change compares summed input plus output with scratch. Negative values indicate lower reported usage. No pricing or inference about other models is implied.

The local importer accepts at most 50 groups in 64 KiB of plain CSV or a JSON array with the same keys. Keep IDs and descriptions as strings, use a boolean for passed, use integers for counts, and use null for unknown cached input in JSON. Avoid identifying data, logs, credentials and spreadsheet formulas. Clearing the comparison or leaving the page discards the results.
