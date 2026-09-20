# RouteNest multi-site map adapters

This local prototype adds RouteNest bus-route overlays for sanitized fixtures representing OsmAPP, Wheelmap, OpenStreetBrowser, OpenStreetMap.org, and OpenRailwayMap. It is not a public release and is not affiliated with those projects.

Hosted access is optional and requested only after the user clicks **Enable RouteNest on this site**. No hosted adapter is statically injected. OsmAPP, OpenStreetBrowser, and OpenStreetMap use public URL center/zoom state; Wheelmap and OpenRailwayMap remain companion-first because a dependable public viewport source was not verified. All sites have the existing RouteNest companion map as a safe fallback.

The shared implementation lives under `apps/chrome-extension/src/adapters`: typed contracts, one URL registry, layered map detection, requestAnimationFrame-throttled viewport bridges, and a RouteNest-owned transparent MapLibre overlay with no tiles. The overlay has one `#routenest-map-overlay-root`, open Shadow DOM, `pointer-events: none`, and complete cleanup.

Common commands:

```bash
make adapters-build
make adapters-test
make adapters-e2e
make adapters-check
make adapter-test SITE=osmapp
make extension-package-local
```

Live sites are inspected and tested manually only. Do not automate or crawl them. See `README_MULTI_SITE_TESTING.md`, `docs/hosted-site-compatibility-and-permissions.md`, and each manual checklist before any hosted smoke test.
