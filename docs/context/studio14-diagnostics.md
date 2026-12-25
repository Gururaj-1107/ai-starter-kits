# Private diagnostics

React uses the existing doctor.mjs --json contract. Standalone exports use Python 3.13 in isolated mode for doctor.py. Run after dependency setup and before app startup. The optional checker probes tools and local availability without installing or starting services. A running Compose database check indicates process state only. Keep .env values, machine paths, source and raw logs out of reports.

SETUP_REPORT.json v1 contains configuration, mode, version and failure codes. The browser rejects mismatched modes, extra fields and unrecognized codes. Treat a report as a local snapshot. Rerun after repairs. For automated evidence use verification.json with the matching project in Continue project. Confirm sample results separately. Never run imported or untrusted source from the browser.
