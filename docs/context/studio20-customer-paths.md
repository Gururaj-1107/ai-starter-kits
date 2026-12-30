# Quick customer verification

Use the loopback preview on port 4181. Its banner identifies the source revision. Temporary accounts and test data reset on restart. Check that the banner matches git rev-parse --short HEAD before sharing the link.

| Path | What to verify |
| --- | --- |
| /catalog/ | Press Ctrl or Command K, search LabReserve, dismiss with Escape. Switch to Compact list, apply a filter and remove its chip. |
| /build/?configuration=study-planner-local-calendar | Preview Saved views and filters. Verify the added file, apply it and undo. Check the shared URL contains only the preset. |
| /build/?configuration=practice-local-bulk-status | Run the extracted ZIP, select records, confirm a result and refresh. A stale batch should update nothing. |
| /starter/?id=spendscope | Import the sample twice. Two expenses total 27.50. A conflicting ID should reject the whole batch. |
| /starter/?id=deploywatch | Record versions and a failure, then roll back. Only prior successes in the same environment qualify. |
| /starter/?id=stockbridge | Dispatch ten units and receive four. Check six in transit and 300 total. |
| /open/ | Reopen a trusted ZIP. Review any unknown baseline or conflict before applying an upgrade. |
| /login/ | Verify sample account isolation and sign-out. A sample identity does not prove hosted OAuth consent. |

Inspect the AI task before download. A 500-token limit should block an oversized packet. Choose References, review the text and verify the context ZIP contains the reviewed message. The separate project ZIP contains source, setup, acceptance criteria and tests. Keep guest work local until an explicit save.
