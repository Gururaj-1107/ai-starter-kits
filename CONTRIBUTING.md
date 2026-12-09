# Contributing

Open an issue for a proposed starter, module, or compatibility change. Include the intended users, capabilities, and configurations you can verify. Keep a pull request focused on one change.

Use Node from `.nvmrc`. Install packages in the repository root and in `site/`. Follow the verification commands in the [README](README.md).

Template and module manifests live in `catalog/`. Pin module versions and standalone lockfiles. Declare each output file and environment variable once. Include a provenance entry for reused code and preserve any required notices. Use placeholders for environment secrets.

For each affected configuration, prove that a fresh ZIP extracts, installs, builds, and starts. Add or update exported verification when behavior changes. If verified prebuilt behavior or the AI context changes, regenerate the benchmark report and include the result in the pull request.
