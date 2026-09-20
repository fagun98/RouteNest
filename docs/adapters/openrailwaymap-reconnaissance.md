# OpenRailwayMap reconnaissance

- Inspection: 2026-07-21; active URLs `https://openrailwaymap.org/` and `https://openrailwaymap.app/#view=1.32/0/0`.
- Sources: [classic OpenRailwayMap](https://github.com/OpenRailwayMap/OpenRailwayMap), GPL-3.0, and [vector version](https://github.com/hiddewie/OpenRailwayMap-vector), GPL-3.0. Contact/privacy: [imprint](https://www.openrailwaymap.org/imprint-en.html).
- Map structure: `.org` exposed one visible Leaflet map (about 980×720 with sidebar) and two iframes; zoom did not change its URL. `.app` exposed three similarly sized `.maplibregl-map` candidates/canvases and `#view=zoom/lat/lon`.
- Redirects/domains: `www.openrailwaymap.org` remained active; `.app` is a separate active vector deployment. No private redirects were followed.
- SPA/sidebar/full screen/replacement: sidebar was observed on `.org`; layer toggles, legends, popups, full-screen, and replacement were not exercised.
- Stable signatures: exact three active host forms, visible Leaflet/MapLibre structure and dimensions. Railway layer settings, legend content, map objects, and generated descendants are never read.
- Mode: companion map because `.org` lacks URL viewport state and `.app` had ambiguous equal map candidates. Fixture-only synchronized overlay uses solid bus lines, white casing, and non-rail symbology.
- Limits: live alignment is intentionally not claimed; layer controls and performance require manual testing.
