# OsmAPP reconnaissance

- Inspection: 2026-07-21; active URL `https://osmapp.org/#5.00/50.0000/14.0000`.
- Source: [zbycz/osmapp](https://github.com/zbycz/osmapp), GPL-3.0; upstream describes React/Next.js and MapLibre.
- Map structure: one visible `.maplibregl-map`, one canvas, MapLibre controls, no iframe; root measured 1280×720. Attribution/control structure remained outside RouteNest.
- URL viewport: `#zoom/latitude/longitude`; a manual zoom changed zoom 4 to 5. Hash navigation is observable; broader SPA replacement was not manually exercised.
- Sidebar/full screen/map replacement: no sidebar in the inspected state; full-screen and replacement not verified live.
- Stable signatures: exact host, visible map-sized `.maplibregl-map`, MapLibre canvas/control structure. Generated descendants are unstable and unused.
- Mode: public-URL-synchronized transparent overlay; companion fallback for an invalid/stale hash, ambiguous map, or measured drift over four pixels.
- Limits: feature panels, resets, live drift, and full-screen still require the manual extension checklist. Structural reconnaissance alone is not a live compatibility claim.
