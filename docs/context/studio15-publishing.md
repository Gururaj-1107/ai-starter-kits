# Project publishing

Use npm run preview:full with the pinned Node version. Sample data resets at restart. Choose User for the creator and Admin in a separate browser context. The smoke test also uses a second local contributor.

The Worker handles GET and POST at /api/v1/community/posts. Enable SHOWCASE_ENABLED only where migration 0016 has run. Repository and package flags are independent. Leave hosted settings untouched. No new object store is required for stories. Disabling the feed preserves its rows.

Showcases use verified account sessions, public bylines, a demo or source link and a rights check. Save a draft explicitly. Crop covers locally to 800 by 450. Only opaque WebP frames of at most 96 KiB are accepted. Metadata is discarded. Limit each account to 30 stories and 45 writes per minute. Retain six recent revisions and the live revision. Keep drafts out of public asset responses.

Review the actual demo, byline rights, links and images before approving each revision. Never execute submitted code automatically. Approved edits replace the live version. Changes or rejection preserve the previous version. Suspension hides the entire story. A separate reviewer handles reported posts. Use the original review tools for GitHub and ZIP submissions.
