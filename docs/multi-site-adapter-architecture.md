# Multi-site adapter architecture

The content script asks `AdapterRegistry` for one adapter matching the current URL. The registry honors build flags, destroys its previous adapter on a site change, and returns no adapter on unsupported pages. The production IIFE statically bundles factories because code-split content scripts are not reliable across MV3 injection; only the matching factory is instantiated.

Each site implements the same `SiteMapAdapter` contract and owns signatures, viewport parsing, fixture metadata, and the adapter entrypoint. Adapters never import each other. Shared code finds the largest visible map, rejects hidden/small candidates, reports multiple candidates, identifies common map-library structure, reports iframe status, and uses narrow mutation/navigation observation.

The preferred renderer is a RouteNest-owned MapLibre map with an empty transparent style and no tile source. It renders only bus route and stop GeoJSON, calls `jumpTo` for viewport updates, and calls `resize` after layout changes. If MapLibre initialization is unavailable, the existing isolated SVG renderer is used. Both renderers use one fixed Shadow DOM root, never modify host children, never receive pointer input, and restore all resources on destroy.

URL-synchronized adapters listen to `hashchange`, `popstate`, resize, and visibility events without patching browser or host prototypes. Local fixtures also expose neutral data attributes and a RouteNest-only event. Companion mode is used when viewport alignment is not defensible. Route selection remains extension-global; adapter/overlay instances remain tab-local.
