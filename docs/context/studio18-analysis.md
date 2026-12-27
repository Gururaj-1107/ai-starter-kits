# Local change review

site/open-project.jsx stages a candidate before replacing the active view. site/task-review.mjs compares tracked fingerprints. site/workspace18.mjs uses static imports, reverse links and simple literal API paths to suggest affected code and related checks. Open Explore dependencies and impact, select a file or a neighbor, then download CHANGE_REPORT.json.

Dependency comparisons use supported package.json entries and simple pinned requirements or Go module versions when both source snapshots are available. The saved workspace retains hashes only. Runtime bindings, dynamic URLs and unrecognized versions can be missed. Inspect sensitive paths and review suggested checks manually. Reports include file paths and may contain private project metadata. The browser never runs uploaded code.
