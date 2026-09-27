# Adapter development guide

Keep site-specific recognition separate from shared map-engine support. A site adapter may supply exact host/path rules, stable visible-container selectors, a documented public integration hook, fixtures, and a narrow exception. Engine code owns discovery and projection for Leaflet, MapLibre/Mapbox GL, Google Maps JavaScript API, and OpenLayers.

Generic inspection starts only after a user action in the extension panel. The locally bundled main-world bridge checks an explicit RouteNest simulator registry or a bounded list of conventional public map handles. It must never crawl arbitrary globals or application objects, hook map constructors, patch host prototypes, read private framework state, intercept requests, extract map markers/tiles, inspect page text, or collect unrelated page data. The bridge has no extension privileges and returns validated viewport/projection data only.

Report library recognition, instance access, viewport readability, and projection usability as distinct capabilities. A visible `.leaflet-container`, `.maplibregl-map`, `.gm-style`, or OpenLayers structure does not prove that RouteNest can safely align routes. Use the host map's public coordinate projection for an overlay. If instance access or projection is unavailable, offer the MapLibre companion map; follow the website only when the centre and ground scale are reliable. Use companion mode for ambiguous candidates, inaccessible frames/shadow roots, unsupported projections or perspective, invalid/stale measurements, and other unsafe alignment.

Preserve exact host permissions, false-by-default site release gates, and local fixtures. Rightmove remains build/runtime gated, collects no property data, and stays companion-only until written permission is supplied. Never mark live compatibility from simulator results.

Verify changes with the relevant adapter and simulator checks (`make adapter-test SITE=<id>`, `make adapters-e2e`, and `make adapters-check`). Host synchronization may be tested only in `sandbox/property-map-simulator`. Live property-site checks are manual and permission-gated; do not automate them in CI.
