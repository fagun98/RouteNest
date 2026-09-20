# OsmAPP manual extension checklist

- [ ] Run `make adapters-build`; load `apps/chrome-extension/dist/chrome-mv3` unpacked, reload the extension, then refresh OsmAPP.
- [ ] Open `https://osmapp.org/` manually; record date, final domain, browser/extension versions, and public hash format.
- [ ] Open RouteNest; verify it says OsmAPP and shows the exact domain before granting access. Test denial once without a repeat prompt.
- [ ] Grant access by click; confirm URL-synchronized mode or record the safe fallback.
- [ ] Search/select route `356`; confirm both variants and stops, then hide/show stops, change direction, hide/show and remove the route.
- [ ] Pan, zoom, resize, open/close a POI panel, reset the map, navigate within the SPA, and test full-screen if offered. Confirm controls, POIs, and attribution remain usable.
- [ ] Replace/remount conditions by navigating away/back; verify one overlay root and complete cleanup on unsupported navigation and permission removal.
- [ ] Record settled pixel drift (target under 4 px), last viewport events, one/five-route responsiveness, and companion fallback behavior.
- [ ] Inspect Network: only the configured RouteNest public API/map provider is allowed; confirm no host content, query, POI, cookie, header, tile, or account data was transmitted.
- [ ] Attach only safe diagnostics; do not include sensitive URL parameters or credentials. Keep public release clearance false without written approval.
