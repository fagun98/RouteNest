# OpenStreetBrowser manual extension checklist

- [ ] Build/load unpacked, reload, and refresh `https://openstreetbrowser.org/` manually; record final domain, versions, and hash format.
- [ ] Verify correct site/exact-domain permission UI; test denial, grant by click, and remove access.
- [ ] Select route `356`; confirm variants/stops and all RouteNest controls.
- [ ] Pan, zoom, resize the sidebar, change thematic categories and basemap, open object popups, navigate hashes/SPA, and test full-screen. Confirm host controls, layers, popups, legend, and attribution are usable and unmodified.
- [ ] Verify URL synchronization, remount after layout/navigation, one root, and cleanup when leaving/removing permission.
- [ ] Measure settled drift under 4 px and responsiveness before RouteNest, with one route, and with five routes; force companion fallback if stale or unsafe.
- [ ] Inspect Network; confirm no category, layer, popup, routing, marker, cookie, account, tile, or private endpoint data was read/transmitted.
- [ ] Copy only safe diagnostics and keep public release clearance false without written approval.
