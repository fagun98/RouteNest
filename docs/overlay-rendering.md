# Extension overlay rendering

The sandbox overlay is one fixed page-level host with an open Shadow DOM containing a responsive SVG. It is transparent and `pointer-events: none`, so simulator controls remain usable. Route data is projected directly from WGS84 longitude/latitude through Web Mercator into the adapter's current geographic bounds and map-container rectangle.

Rendering is deterministic:

- a TfL line ID string maps to a stable, contrast-aware palette color;
- all selected route variants remain represented;
- inbound lines are solid and outbound lines are dashed, with visible route labels providing a color-independent distinction;
- stop symbols are optional and use the same projected coordinate system;
- up to ten routes share one DOM/SVG tree rather than one overlay per route.

Geometry from TfL is used as supplied by Phase 1. A line derived from ordered stops retains the `constructed_from_stop_sequence` label and is never described as road-accurate.

Updates are coalesced through `requestAnimationFrame`. Resize, pan, zoom, scroll, and route-state changes update SVG attributes and paths without recreating unrelated UI. Cleanup cancels pending frames, disconnects observers, removes every listener, and removes the overlay host. Companion mode renders an independent schematic SVG in the side panel and explicitly states that it is not aligned to the property map.
