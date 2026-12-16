# Screenshot viewer | 16 December 2026

The shared screenshot dialog fits images to the viewport. Zoom doubles the displayed size inside a scrollable area while the toolbar stays visible. Closing restores focus and resets zoom. Only the viewer styles in site/site.css belong to this change. Separate hover edits remain unstaged.

The site build and four focused browser tests passed. A Chrome sweep of all 79 starter overviews at 1136 x 692, 360 x 740 and 640 x 320 found no overflow or distorted images in fit mode. The regression test also covers zoom, refitting, dismissal and reopening. Next check the final preview on port 4181. No export or deployment changes. The [Google sign-in handoff](2026-12-16-google-option.md) still applies.
