# Phase 2 implementation plan

Status: implemented as a local prototype on July 21, 2026.

## Decisions

- Keep Phase 1's `routenest_bus_overlay` schema and `public.bus_overlay_*` read RPCs unchanged.
- Extract the existing deterministic route color, GeoJSON collection, fixture, and route-client behavior into shared packages.
- Use a React/Vite Manifest V3 extension with a module service worker, Chrome side panel, versioned messages, `chrome.storage.local`, and isolated-world content script.
- Use a pointer-transparent SVG overlay in the RouteNest-owned sandbox. It needs no basemap, tile provider, host token, or remote executable code.
- Keep Rightmove behind build, runtime, host-permission, and written-permission gates. Until written permission exists, detection reports companion-map mode and never mounts an overlay on Rightmove.
- Run all automated browser interaction against the local simulator; live Rightmove remains a manual, non-CI check.

## Delivered phases

1. Repository audit: Phase 1 contracts, RPC names, fixtures, state, colors, and rendering were identified and reused.
2. Legal and technical reconnaissance: current Chrome side-panel/content-script guidance and Rightmove's February 2026 Terms were reviewed; safe map-container facts were recorded.
3. Extension shell: MV3 manifest generation, side panel, service worker, content script, feature flags, icons, strict CSP, and production validation were added.
4. Data and state: validated public RPC client, fixture client, request deduplication, versioned cache, state migration, multi-route selection, visibility, direction, and stops were added.
5. Adapters: generic contract, sandbox adapter, synchronized overlay, safe Rightmove detection, delayed mount, replacement, cleanup, and companion fallback were added.
6. Quality: unit/component/fixture tests, persistent-context extension E2E, secret/package validation, deterministic packaging, and documentation were added.

## Publication blockers

- No written permission or legal clearance for a Rightmove-enabled release has been supplied.
- A Rightmove-enabled build must therefore remain local and must not be submitted to the Chrome Web Store.
- Chrome Web Store privacy, support, screenshots, listing copy, and final policy review remain future work.
