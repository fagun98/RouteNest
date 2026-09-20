# OpenStreetMap.org adapter

`OpenStreetMapAdapter` matches the canonical and redirect host, parses the public `map` hash, and detects a visible Leaflet root. Paths beginning `/edit` report the `edit` page kind and never mount RouteNest. The overlay is pointer-transparent and does not cover or alter controls or attribution.

Local tests cover route 356, stops, viewport/layout changes, replacement, visibility/removal, cross-tab state, and cleanup. Search, directions, and object-panel compatibility remain manual.
