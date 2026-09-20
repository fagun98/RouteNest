# Adapter performance report

Measured 2026-07-21 on sanitized local fixtures in headless Chromium:

- Five adapter scenarios plus cross-tab coverage completed in roughly 9 seconds of the 16.4-second full extension E2E run; individual adapter scenarios were about 1.4–1.6 seconds.
- Production content bundle: about 1,140 kB raw / 303 kB gzip. Side panel: about 284 kB raw / 85 kB gzip. The large content bundle is primarily locally bundled MapLibre and contains no remote executable code.
- Viewport work is event/MutationObserver based and requestAnimationFrame throttled; there is no polling and no React render per map frame.
- Fixture tests verified pan, zoom, sidebar resize, one root, replacement, cleanup, and released MapLibre instance count. The 25-cycle test retained zero roots and zero map instances.

Not yet measured: live-site idle CPU, before/one-route/five-route frame timing, device-pixel-ratio drift, and live memory trend. Those require the manual checklists; no live performance claim is made. A future optimization is splitting or lazily injecting renderer code if MV3 content-script chunk loading can be proven reliable.
