# Extension troubleshooting

## The panel does not open

Confirm Chrome 114+, reload RouteNest at `chrome://extensions`, check that the generated folder contains `manifest.json`, and inspect the background service worker. Click the toolbar icon again from a normal browser tab.

## The sandbox is unsupported

Run `make extension-dev`, open exactly `http://127.0.0.1:4173`, ensure `VITE_ENABLE_SANDBOX_ADAPTER=true`, rebuild/reload the extension, and refresh the page. An existing content script is not replaced until refresh.

## Search returns no routes

For local testing set `VITE_ROUTE_DATA_SOURCE=fixture`. For public data, provide only the HTTPS Supabase URL and publishable key, confirm Phase 1 data exists, and inspect worker network requests to the three allowed `bus_overlay_*` RPCs. Never paste credentials into logs or issues.

## The overlay is missing or stale

Confirm a route is selected and visible, enable stops only if desired, inspect the `routenest-overlay-root` Shadow DOM, and use the simulator's replace/delayed/SPA controls. Reload the page after extension changes. Host controls should still receive pointer input.

## State did not recover

Inspect `chrome.storage.local` from Extension DevTools. Unsupported/old state is migrated or reset to safe defaults. Uninstalling or clearing extension storage intentionally removes selections and cache.

## Rightmove does not activate

This is the expected safe default. No written permission was supplied. The adapter requires build enablement, legal clearance, explicit optional host permission, and a supported map URL; even then, the current implementation reports companion mode. Do not bypass the gate.

## Build or package validation fails

Run `make extension-clean`, `make extension-build`, and `make extension-check`. Remove source maps from production, remote script references, unexpected origins, or secret-like configuration. Do not weaken the validator. Use `make extension-package` so the ZIP has `manifest.json` at its root.
