# Project Studio 2.0 acceptance record
Starting point e246bda (PR #31). A complete row needs reproducible evidence. Keep observed sessions separate from synthetic tests.

|Work|State|Starting evidence and remaining gate|
|---|---|---|
|1. Recovery|Complete|AGENTS.md and node catalog/context-check.mjs. Owner and main matched. Contributor homepage c00fec7 separate.|
|2. Requirements|Complete|node --test site/architect.test.mjs passed 200/200 authored top-three cases and explicit conflict and exclusion assertions. Heuristic extraction requires review.|
|3. Customization|Partial|site/records.test.mjs packages twelve record panels. Three SQLite exports persisted typed fields, samples and relations after restart. These extend the app in separate tables. Native domain field renaming remains open.|
|4. Discovery|Partial|Direct starter routes include first workflow, setup, schema and API. Existing screenshots are used only when available. Full screenshot coverage pending.|
|5. Diagnostics|Complete|site/health.mjs compares runtime declarations, resolved packages and local references. node --test site/upgrade-runtime.test.mjs passed all eight preservation checks. Dynamic references still need inspection.|
|6. Designer|Missing|Practice, Construction and Roadmap need additive related records and API previews.|
|7. AI context|Partial|32 authored cases in site/context-benchmark.mjs. Need 50, scope controls and reuse.|
|8. Recovery exports|Partial|site/studio.mjs and v3 checkpoints. Need comparison, stale context and verification.|
|9. Modules|Missing|Six features. Need CSV import and notifications for two hosts each.|
|10. Starters|Missing|51 starters and 76 presets. Need apartment, fleet, research, asset and career workflows.|
|11. Contributor feedback|Partial|Draft #28 external. Keep reviews separate from execution.|
|12. Study tools|Partial|docs/USER_TRIALS.md. Need anonymized summaries and local feedback.|
|Observed sessions|External|Six volunteers still needed. No claims about total agent savings.|

Protected merges after 5, 8, 10 and 12 require green Windows and Linux checks on the exact submitted head. No production changes.
