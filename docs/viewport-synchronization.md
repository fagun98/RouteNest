# Viewport synchronization

`MapViewport` carries longitude/latitude center, zoom, bearing, pitch, optional bounds, and a timestamp. Parsers reject non-finite values, longitude outside ±180, Web Mercator latitude outside ±85.05112878, and zoom outside 0–24.

OsmAPP parses `#zoom/lat/lon`; OpenStreetBrowser and OpenStreetMap parse the public `#map=zoom/lat/lon` field. Fixture bridges read RouteNest-owned data attributes. Wheelmap and the inspected OpenRailwayMap deployment do not expose a dependable URL viewport, so they do not claim automated alignment.

Events are coalesced with `requestAnimationFrame`; the overlay updates its MapLibre instance directly with `jumpTo`, then resizes on host layout, browser resize, scroll, and visibility changes. There is no React render per map frame and no feedback into a hosted map. Observers and listeners are released on navigation, replacement, permission removal, and page teardown.

The target settled drift is under four pixels. Local fixtures verify deterministic viewport changes but are not a live drift measurement. A live manual check must record drift; persistent or stale alignment requires companion mode.
