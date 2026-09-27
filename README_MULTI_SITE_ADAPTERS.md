# RouteNest map-engine adapters

RouteNest separates page-specific recognition from shared map-engine support. The shared support targets Leaflet, MapLibre/Mapbox GL, Google Maps JavaScript API, and OpenLayers. Library detection only identifies a possible map; overlay mode also requires access to its public runtime object and a usable viewport projection.

For ordinary pages, inspection starts only after the user requests it from the extension panel. The extension injects its locally bundled bridge into the active top-level document. The bridge reads a bounded list of conventional public map handles or the explicit simulator registry; it does not crawl arbitrary application objects. If the host hides its map object or its projection is unsupported, RouteNest keeps selected routes in the MapLibre companion map. Rightmove remains disabled by default and companion-only until written permission is supplied.

The host overlay uses the host engine's own projection. The companion map uses locally bundled MapLibre with OpenFreeMap's Positron style and hosted map tiles. Companion following is one-way when centre and ground scale are reliable; otherwise it is independent. The OpenFreeMap public service has no RouteNest uptime guarantee.

Map synchronization tests target only `sandbox/property-map-simulator`. Simulator coverage does not establish live compatibility. Never automate live property-site checks or inspect/crawl hosted sites in CI. See `README_MULTI_SITE_TESTING.md`, `docs/hosted-site-compatibility-and-permissions.md`, and `docs/multi-site-adapter-architecture.md`.
