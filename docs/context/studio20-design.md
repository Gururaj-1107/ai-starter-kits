# Platform appearance

site/system.css owns the semantic day and night tokens. The main and elevated surfaces use soft gray or charcoal. Use --action with --accent-ink for filled buttons and --accent for links and focus rings. Night actions use #927aff to meet the contrast check with dark text. Keep success, warning and danger colors semantic. Run the contrast test in site/architect.test.mjs after changing tokens.

Appearance follows the OS until a manual choice. The Vite scope excludes live demos. Exported projects own their styles. The home cutaway uses real previews, CSS transforms, pointer tilt and keyboard layer controls. Reduced motion disables the tilt and transitions. Check the gallery, menu and form states at narrow and wide sizes before approval.
