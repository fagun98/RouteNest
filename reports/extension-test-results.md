# Phase 2 extension test results

Date: July 21, 2026. Result: **passed for the local prototype**.

## Required repository gates

| Command                | Result | Evidence                                                                                                                                                                                                                                                                                      |
| ---------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make check`           | Pass   | Prettier, ESLint, Ruff, TypeScript, mypy, 17 Vitest tests, 14 pytest tests, immutable migration validation, secret scan, and Next.js production build passed. The sandboxed build could not bind Turbopack's internal local port; the identical command passed with local-process permission. |
| `make verify-database` | Pass   | Read-only verification passed; route search measured 126.02 ms.                                                                                                                                                                                                                               |
| `make verify-demo`     | Pass   | Route 356 has 2 variants and 105 ordered route-stop rows.                                                                                                                                                                                                                                     |
| `make e2e`             | Pass   | 5 Playwright cases passed and the desktop-only duplicate mobile-panel case was intentionally skipped.                                                                                                                                                                                         |

No migration or remote write was performed.

## Extension gates

| Command                  | Result | Evidence                                                                                                   |
| ------------------------ | ------ | ---------------------------------------------------------------------------------------------------------- |
| `make extension-check`   | Pass   | Production build, 9 extension test files/26 tests, MV3/build validator, and repository secret scan passed. |
| `make extension-e2e`     | Pass   | 3 persistent-context Chromium tests passed in 6.2 seconds.                                                 |
| `make extension-package` | Pass   | Deterministic local archive and SHA-256 file created; production validation repeated afterward.            |

The unit/component suite covers the public route client, response validation, request deduplication and cache, route colors/render collections, message validation, state migration, visibility, direction, optional permission logic, URL matching, sanitized Rightmove map shapes, projection, overlay pointer transparency/cleanup, header/status/banner/search/selection/stops/clear/permission-denial UI, and errors.

The unpacked-extension E2E verified the Side Panel API, sandbox detection, route 356 search/selection, two route variants, stops, pan, zoom, hide/re-enable, cached state, route 24 multi-route behavior, remove, clear, container replacement, SPA cleanup/remount, refresh persistence, delayed mount, narrow layout, host-control interactivity, HTTP request allowlisting, and forbidden bundle markers.

## Rightmove testing status

Current terms and safe structural reconnaissance were reviewed manually. No live Rightmove extension smoke test was run because written permission was not supplied. Live Rightmove remains excluded from CI; the adapter's selected mode is companion map.
