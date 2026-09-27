# Extension overlay rendering

The host overlay is one page-level host with an open Shadow DOM containing a responsive canvas. It is transparent and `pointer-events: none`, so host controls remain usable. Route coordinates are projected through the selected host engine's public projection and drawn relative to the map container; this avoids assuming that the host map and the extension renderer use the same zoom scale. Detection of a container alone never enables an overlay.

Rendering is deterministic:

- a TfL line ID string maps to a stable, contrast-aware palette color;
- all selected route variants remain represented;
- inbound lines are solid and outbound lines are dashed, with visible route labels providing a color-independent distinction;
- stop symbols are optional and use the same projected coordinate system;
- up to ten routes share one canvas rather than one overlay per route.

Geometry from TfL is used as supplied by Phase 1. A line derived from ordered stops retains the `constructed_from_stop_sequence` label and is never described as road-accurate.

Updates are coalesced through `requestAnimationFrame`. Resize, pan, zoom, rotation where supported, and route-state changes redraw the canvas without recreating unrelated UI. Cleanup cancels pending frames, disconnects observers, removes every listener, and removes the overlay host. Companion mode uses MapLibre and a real street basemap. It follows the website only while reliable centre and ground-scale telemetry is available; otherwise it remains independent and labels that state clearly.
