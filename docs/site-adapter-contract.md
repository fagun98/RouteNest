# Site adapter contract

Every supported host implements the generic contract in `apps/chrome-extension/src/adapters/site-adapter.ts`. The content controller, state manager, and renderer do not contain site-specific selectors.

An adapter supplies:

- stable `id`, supported URL matching, and page-kind classification;
- asynchronous map discovery without reading unrelated page content;
- a declared integration mode: synchronized overlay, native host layer, companion map, or unsupported;
- a mount operation returning an idempotent handle;
- viewport reads or documented viewport events when synchronization is safe;
- diagnostics and complete `unmount` cleanup.

The mounted handle owns its observers, event listeners, animation frames, Shadow DOM root, and any bridge subscription. Calling cleanup more than once must be safe. A removed or replaced map container causes the controller to unmount the old handle before mounting a new one.

Host input remains authoritative. RouteNest overlays use `pointer-events: none`, do not alter host map state, do not patch host JavaScript, and do not capture clicks, scroll, keyboard, drag, or touch. A site without a trustworthy viewport source must choose companion mode instead of approximating alignment.

Adapter boundaries accept and emit schema-versioned RouteNest values only. They never return property/listing content, credentials, cookies, or private endpoint data. New adapters must meet the checklist in `future-site-adapters.md`.
