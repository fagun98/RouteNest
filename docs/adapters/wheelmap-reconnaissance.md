# Wheelmap reconnaissance

- Inspection: 2026-07-21; active URL `https://wheelmap.org/`.
- Source: [sozialhelden/wheelmap-frontend](https://github.com/sozialhelden/wheelmap-frontend), MIT; React/Next.js/TypeScript. Hosted [terms](https://news.wheelmap.org/en/terms-of-use/) prohibit disruptive or excessive use.
- Map structure: a visible main `section.leaflet-container` (1267×713) with Leaflet controls/attribution and a nested Mapbox GL canvas layer; one iframe was present but not used.
- URL viewport: manual zoom did not change the URL. A safe public viewport bridge was not found.
- SPA/sidebar/full screen/replacement: not verified live. Dense markers and host interactions were not inspected or extracted.
- Stable signatures: exact host, main/section Leaflet container, visible dimensions, Leaflet pane/control structure. Nested generated classes and marker DOM are unstable and unused.
- Mode: companion map. A synchronized overlay is used only by the sanitized fixture.
- Limits: search panels, popups, marker density, mobile layout, and live performance need manual extension testing; no hosted compatibility claim is made.
