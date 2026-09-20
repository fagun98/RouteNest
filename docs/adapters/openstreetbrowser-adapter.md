# OpenStreetBrowser adapter

`OpenStreetBrowserAdapter` parses only the `map` field of the public hash and follows the selected visible Leaflet container. It never reads thematic categories, object popups, host layers, or routing inputs and adds no competing legend.

The fixture verifies route 356, stops, viewport events, sidebar resize, map replacement, and cleanup. Hosted alignment is not release-cleared and must fall back when URL state is invalid or drift is unsafe.
