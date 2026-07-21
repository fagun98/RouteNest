# RouteNest Chrome extension

RouteNest Phase 2 is a local Manifest V3 Chrome-extension prototype for comparing London bus routes while viewing a supported map page. It searches validated Phase 1 route data, keeps up to ten route selections, renders a synchronized overlay only in the RouteNest-owned sandbox, and supplies a companion map when a host map cannot be safely synchronized.

It is not a property-search product, does not read property information, does not provide live arrivals or vehicle positions, and is not ready for the Chrome Web Store. RouteNest is not affiliated with Rightmove or Transport for London.

## Architecture

```mermaid
flowchart LR
  Panel["Side Panel"] <--> Worker["Service Worker"]
  Worker <--> Content["Content Script"]
  Content <--> Adapter["Site Adapter"]
  Adapter <--> Overlay["Transparent Overlay"]
  Worker <--> API["Supabase Public Route API"]
```

The service worker owns public route API access, validated caching, persistent state, optional host permission, and tab messaging. The content script runs in an isolated world, chooses a site adapter, and owns overlay cleanup. The side panel owns all controls and the independent fallback map. The sandbox adapter is the only synchronized overlay target; the Rightmove prototype deliberately selects companion-map mode.

## Repository map and Phase 1 reuse

- `apps/chrome-extension`: generated manifest, background worker, side panel, content controller, adapters, overlay, state, messages, and validation.
- `packages/contracts`: reused Zod contracts for route search, geometry, stops, directions, sync status, and selections.
- `packages/route-client`: shared public-RPC and deterministic fixture clients, Zod boundary validation, cache, and request deduplication.
- `packages/route-rendering`: shared route colors and combined line/stop GeoJSON generation, also used by the Phase 1 web map.
- `sandbox/property-map-simulator`: neutral RouteNest-owned map simulator for delayed mount, replacement, resize, pan, zoom, SPA, full-screen, and narrow-layout tests.
- `tests/extension`: persistent-context Chromium tests with the unpacked extension.

No database migration was needed. The browser client uses only the existing read-only `public.bus_overlay_*` RPC boundary:

- `bus_overlay_search_routes`
- `bus_overlay_get_routes_by_line_ids`
- `bus_overlay_get_sync_status`

## Manifest permissions

- `storage`: selected routes, presentation choices, runtime permission state, and the versioned route cache.
- `sidePanel`: the primary RouteNest UI.
- `scripting`: programmatic injection after an optional site permission is granted.
- `tabs`: supported-URL detection and tab-specific side-panel/content coordination; URLs are not persisted.
- `http://127.0.0.1:4173/*`: local simulator access when the sandbox adapter is enabled.
- The configured public Supabase HTTPS origin: validated public RPC calls only.
- `https://www.rightmove.co.uk/*`: optional host permission, requested only by an explicit user action; never a production static match.

There is no cookies, history, webRequest, private API, remote-code, or broad all-sites permission. Details are in `docs/extension-permissions.md`.

## Configuration

Copy `apps/chrome-extension/.env.example` to the ignored `apps/chrome-extension/.env.local` when explicit configuration is needed:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_ROUTE_DATA_SOURCE=fixture
VITE_ENABLE_SANDBOX_ADAPTER=true
VITE_ENABLE_RIGHTMOVE_ADAPTER=false
VITE_RIGHTMOVE_PERMISSION_CLEARED=false
```

Only the Supabase URL and publishable browser key may be supplied. Never put a TfL key, service-role key, database URL, password, or authorization header in extension configuration. Development defaults to fixture data; production uses public Supabase configuration when present and otherwise retains a deterministic fixture fallback for the local prototype.

The permission-cleared flag is an engineering gate, not proof of consent. A production build fails when Rightmove is enabled but that flag is false.

## Data, state, and messages

The panel sends versioned, schema-validated messages to the service worker. The worker validates public RPC responses before storing or forwarding them. Critical selections are kept in `chrome.storage.local`; worker memory is disposable. The content script receives only bus-route presentation state and geometry. It does not receive, request, or return property data.

State stores line IDs as strings, preserves direction and route variants, limits selection to ten routes, and separates visibility from cached data. Hiding and re-enabling a route therefore avoids an unnecessary fetch. Ordered-stop fallback geometry remains explicitly labeled `constructed_from_stop_sequence`.

See `docs/data-flow.md` and `docs/site-adapter-contract.md`.

## Sandbox and Rightmove status

The local simulator is the automated integration target. Its adapter synchronizes the transparent SVG to a documented simulator viewport event, watches for delayed or replaced map roots, and never intercepts pointer input.

Current Rightmove status: safe map-container detection was observed, but no written permission or documented safe viewport source is available. The adapter is off by default, its live mode is `companion-map`, and live testing is manual-only after permission. It never reads listings, markers, prices, addresses, property IDs, agent data, filters, account data, cookies, tokens, or private endpoints.

The controlling requirements and disable procedure are in `docs/rightmove-legal-and-permission-gate.md`; observed structural facts are in `docs/rightmove-reconnaissance.md`.

## Build, test, and package

```bash
make extension-setup
make extension-dev
make extension-build
make extension-test
make extension-e2e
make extension-check
make extension-package
make extension-clean
```

`make extension-build` writes `apps/chrome-extension/dist/chrome-mv3/`. `make extension-package` creates a deterministic ZIP and SHA-256 file under `artifacts/`; it does not publish anything. Full instructions are in `README_EXTENSION_TESTING.md`.

## Debugging and privacy

Inspect the worker from `chrome://extensions`, open side-panel DevTools from the panel, and inspect the isolated content-script context from page DevTools. Adapter status and diagnostics are visible in the panel. Inspect `chrome.storage.local` only on your own development profile. Never log credentials or complete authorization headers.

The extension contains no analytics or advertising SDK, creates no account, sends no property information, and makes no TfL request. Its only data network boundary is the configured public Supabase route API. See `PRIVACY.md`, `docs/extension-security.md`, and `docs/troubleshooting-extension.md`.

## Attribution and future adapters

Data provided by Transport for London. RouteNest is not an official TfL product. The transparent host overlay uses no remote tiles or map assets; the companion view is a schematic rendering of route data rather than a road map.

Additional property or mapping sites require a new adapter, a current legal/technical review, narrow permissions, sanitized fixtures, and simulator-first synchronization tests. See `docs/future-site-adapters.md`.
