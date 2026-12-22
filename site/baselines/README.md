# Upgrade pilot baselines

These exported file maps come from Starter Kits `v1.1.0` at `0945b214a80dab853d58d0579bfad8ca7fcd0f60`. Each contains the unmodified output of `composeProject` with zero reviewed tasks. The browser loads a baseline on demand for its exact configuration and derives its ID from the starter identity and SHA-256 file hashes.

To verify provenance, check out the tag and compose `tracker-local` and `inventory-docker-auth` using that checkout's catalog, `sourcePaths`, and `composeProject`. Compare the resulting path and content entries with the matching JSON maps. The runtime tests boot those exact file maps, apply the browser upgrade, and reopen the previous SQLite file or PostgreSQL volume.

The construction, roadmap, field-inspection and experiment-tracker maps and catalog-e246bda.json preserve the pre-Studio 2.0 export from e246bda. Recompose the corresponding local presets at that revision to verify them.

The catalog-3ed0689.json fingerprint inventory is the 85-preset tree before integrating work/vaidy. Recompose the defaults and feature presets at 3ed0689 to verify the file hashes.

The e2c0d61 inventory preserves all 113 configurations before Studio 4 extended the shared role and workflow test files.

The ec75754 inventory preserves 118 configurations from Studio 4 before the role and harness additions in Studio 5.

The 49 additional fingerprints from 1c08944 cover the remaining Studio 8 configurations after excluding IDs already present in historical snapshots. Compose with normalized LF sources before changing verification.
