# RouteNest Bus Overlay

RouteNest Bus Overlay is a standalone London-bus map and local Chrome-extension prototype for searching static TfL routes, displaying every stored route variant and stop, and independently controlling up to ten overlays. It reuses the existing RouteNest Supabase project but stores all bus data in the private `routenest_bus_overlay` schema.

Version 1 intentionally excludes apartments, property search, live arrivals, live vehicle positions, disruptions, accounts, payments, saved searches, and browser-extension injection.

## Architecture

```mermaid
flowchart LR
  TfL["TfL Unified API"] --> Sync["Server-only Python synchronizer"]
  Sync --> DB["Supabase PostgreSQL + PostGIS\nroutenest_bus_overlay"]
  DB --> RPC["Read-only bus_overlay_* RPCs"]
  RPC --> Web["Next.js + MapLibre frontend"]
  RPC --> Extension["Manifest V3 Chrome extension"]
```

The frontend lives in `apps/web`, the extension in `apps/chrome-extension`, shared code in `packages`, the owned map simulator in `sandbox/property-map-simulator`, Python synchronization and verification utilities in `scripts`, and immutable SQL in `supabase/migrations`. There is no FastAPI service.

## Prerequisites

- Node.js 22.13 or newer with npm
- Python 3.11 or newer
- Access to the existing RouteNest Supabase project
- Newly regenerated TfL primary and secondary subscription keys

The TfL keys previously pasted into chat are exposed and must not be used. Put replacements only in the ignored root `.env` or export them in the shell.

## Secure environment setup

The bootstrap utility copies only Supabase settings from `OLD_PROJECT_PATH` or the sibling `Project-Apartment Search App`. It never copies the old TfL key and never prints a value.

```bash
make setup
make env
```

Required variables are documented in `.env.example`. Generated `.env` and `apps/web/.env.local` files are owner-only. Only the Supabase URL, publishable key, map style URL, and fixture/data-source flag enter the browser.

The default map style is OpenFreeMap Liberty. Set `NEXT_PUBLIC_MAP_STYLE_URL` to another MapLibre-compatible style when required and update CSP allowlists for every tile, sprite, glyph, and style origin.

## Database and synchronization

Always preflight before applying migrations:

```bash
make db-check
make db-migrate
make sync-route ROUTE=356
make verify-database
make verify-demo
make sync-bus-routes
```

Direct SQL operations are project-reference checked, TLS-only, advisory locked, checksum protected, and restricted to the dedicated schema and prefixed public functions. Full sync is resumable and only deactivates missing routes after a complete successful inventory run.

Advanced synchronization examples:

```bash
.venv/bin/python scripts/sync_tfl_bus_routes.py --route 356 --dry-run
.venv/bin/python scripts/sync_tfl_bus_routes.py --all --resume
.venv/bin/python scripts/sync_tfl_bus_routes.py --all --force-refresh
```

TfL responses are cached without credentials under ignored `data/cache/tfl`. The default 40 requests per minute is deliberately below the subscribed limit. A rejected primary key may fall back once to the secondary; rate limits never cause key switching.

The verified July 21, 2026 synchronization stored all 676 advertised routes as 1,401 active variants, 19,994 unique stops, and 55,968 ordered route-stop rows. The ignored local cache contains 1,353 credential-free responses. See `reports/database-verification.json` and `reports/tfl-sync-report.json` for observed details.

## Development and quality

```bash
make dev
make lint
make typecheck
make test
make e2e
make build
make check
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). For deterministic UI work without Supabase data, run with `NEXT_PUBLIC_ROUTE_DATA_SOURCE=fixture`.

## Chrome extension prototype

Phase 2 adds a locally loadable Manifest V3 extension with a side panel, multi-route state, a reusable public route client, a pointer-transparent synchronized overlay for the RouteNest-owned sandbox, and a companion-map fallback. Start here:

```bash
make extension-setup
make extension-build
make extension-test
make extension-e2e
make extension-package
```

The unpacked directory is `apps/chrome-extension/dist/chrome-mv3/`. The local release archive is written under `artifacts/`. See `README_EXTENSION.md` for the system overview and `README_EXTENSION_TESTING.md` for exact installation and testing steps.

The Rightmove adapter is a local, non-affiliated technical prototype. No written permission has been supplied, no property information is collected, and the production build keeps Rightmove behind optional user-granted host permission and a separate legal/build gate. It must not be published, submitted, or live-automated. See `docs/rightmove-legal-and-permission-gate.md`.

## Map and data behavior

- Search is debounced by 250 ms, ranks exact route numbers first, and supports night-route text.
- Selected TfL line IDs and directions are stored in the URL; URL state takes precedence over local storage.
- Disabling a route hides its line and stops without evicting cached data.
- TfL geometry is used only when it unambiguously matches a variant. Ordered-stop fallback geometry is labeled and never represented as road-accurate.
- The map uses one stable WebGL instance and combined GeoJSON sources rather than React markers.

Data provided by Transport for London. RouteNest is not an official TfL product. Map service availability and attribution remain subject to [OpenFreeMap terms](https://openfreemap.org/tos/) and [OpenStreetMap copyright](https://www.openstreetmap.org/copyright).

## Troubleshooting

- `Missing required variables`: run `make env` after placing regenerated TfL keys in the new ignored `.env`.
- `Database URL is not scoped`: confirm the URL/pooler username matches `SUPABASE_PROJECT_REF`.
- `Bus data has not been synchronized yet`: apply migrations and sync route 356.
- `Map style failed to load`: verify the style URL, provider availability, attribution, and CSP origins.
- Migration checksum drift: never edit an applied migration; add a new ordered file.

See `docs/` for schema, synchronization, rendering, extension architecture, security, and adapter details.
