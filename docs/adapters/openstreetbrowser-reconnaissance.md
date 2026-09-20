# OpenStreetBrowser reconnaissance

- Inspection: 2026-07-21; active URL `https://openstreetbrowser.org/#map=11/...`.
- Source: [plepe/openstreetbrowser](https://github.com/plepe/openstreetbrowser), GPL-3.0. A separate hosted-service terms page was not located.
- Map structure: one visible Leaflet map (about 789×720 because a sidebar was open), Leaflet canvas/tile/control and attribution structure, no relevant iframe.
- URL viewport: hash contains `map=zoom/latitude/longitude` plus public basemap state; manual zoom changed zoom 10 to 11. RouteNest parses only `map` and ignores categories/basemap.
- SPA/sidebar: hash navigation and sidebar layout were observed; full-screen and container replacement were not exercised live.
- Stable signatures: exact host, visible `.leaflet-container`, Leaflet pane/control structure. Thematic categories, object popups, layers, and generated classes are unstable/host data and are never read.
- Mode: URL-synchronized transparent overlay; companion fallback.
- Limits: live category changes, popups, five-route performance, replacement, and pixel drift require the manual checklist.
