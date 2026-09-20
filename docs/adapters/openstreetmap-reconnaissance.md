# OpenStreetMap.org reconnaissance

- Inspection: 2026-07-21; active URL `https://www.openstreetmap.org/#map=5/...`.
- Source: [openstreetmap/openstreetmap-website](https://github.com/openstreetmap/openstreetmap-website), GPL-2.0; Ruby on Rails with Leaflet. Hosted use is governed by the [OSMF Terms of Use](https://osmfoundation.org/wiki/Terms_of_Use).
- Map structure: one visible `.leaflet-container` (1280×665), Leaflet tiles/canvas, labeled controls, and attribution; no iframe used.
- URL viewport: `#map=zoom/latitude/longitude`; manual zoom changed zoom 4 to 5. Normal hash navigation is observable.
- SPA/panels/full screen/replacement: normal map layout was inspected; search, directions/object panels, full-screen, and replacement still need manual extension testing.
- Stable signatures: exact canonical/redirect host, visible Leaflet root, pane/control/attribution structure. Search results, markers, object content, and edit DOM are unstable and never read.
- Mode: URL-synchronized transparent overlay on viewing pages; `/edit` is explicitly unsupported; companion fallback on unsafe alignment.
- Limits: unsaved edits and editing APIs are never accessed. Live drift and panel interactions are unverified.
