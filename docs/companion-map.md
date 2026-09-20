# Companion map

The side-panel companion map uses the existing RouteNest route collections and projection. It draws selected London bus variants, inbound/outbound styling, stops, and fit bounds without reading a hosted map or requesting hosted tiles.

It is the default hosted behavior for Wheelmap and OpenRailwayMap and the safety fallback for missing/ambiguous maps, inaccessible iframes, invalid or stale viewports, excessive drift, or DOM changes. The panel labels the view **Companion map** and does not imply alignment with the host. Search, direction, visibility, stop visibility, fit, removal, and clear-all continue to work.
