# Community revision review

Use the creator form to document difficulty and limitations. For an archive update, compare the published ZIP and the candidate in their separate inputs. This is a local file comparison. Check release notes, support questions, licensing and the first workflow independently.

Worker migration 0019 adds studio_checks. A reviewer other than the author can record a public environment and pass or fail for the current published showcase revision. Approval is a separate decision. A later revision does not inherit an earlier check. The latest check for each revision replaces its earlier outcome. Never include secrets or personal identifiers in a public environment description.

Test worker/showcase.test.mjs and site/showcase.smoke.mjs with a disposable local Worker. Apply no remote changes as part of this cycle. Verify migration order and staging access separately before any approved release.
