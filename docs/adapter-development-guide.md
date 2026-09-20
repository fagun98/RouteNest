# Adapter development guide

Add a site directory containing `<site>-adapter.ts`, `<site>-signatures.ts`, `<site>-viewport-bridge.ts`, and `<site>-fixtures.ts`; never import another site adapter. Add the exact host matcher, optional permission, build flag, false-by-default release gate, registry factory, fixture path, contract cases, E2E scenario, reconnaissance, adapter note, and manual checklist.

Detection should combine exact host/path, a visible map-sized container, semantic/library structure, dimensions, iframe status, and delayed observation. Prefer stable upstream-documented classes over generated descendants. When several maps are visible, select the largest and warn; use companion mode if candidates are similarly sized or the viewport cannot be validated.

Do not use host globals, private APIs, request interception, cookies, prototype patches, tile capture, marker extraction, or copied host HTML/assets. A native layer is allowed only through a documented stable public hook. Otherwise use the transparent RouteNest overlay, public URL state, manual alignment, or companion mode in that order.

Verify `make adapter-test SITE=<id>`, `make adapters-e2e`, `make adapters-check`, the 25-cycle leak test, the network allowlist, and the manual checklist. Never mark live compatibility from fixture results.
