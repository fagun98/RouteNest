# OpenStreetMap.org manual extension checklist

- [ ] Build/load unpacked, reload, and refresh `https://www.openstreetmap.org/` manually; record domain, versions, and current `#map` format.
- [ ] Verify correct site/exact-domain permission UI; test denial, click-to-grant, and removal.
- [ ] Select route `356`; confirm variants/stops, direction, visibility, fit, and removal.
- [ ] Pan, zoom, resize, use search results, directions, object panels, and internal navigation. Confirm controls and attribution remain fully usable.
- [ ] Open `/edit` and confirm RouteNest reports unsupported, mounts no overlay, and reads no unsaved edit or editing API; return to view mode and verify remount.
- [ ] Confirm one root, container replacement/navigation cleanup, and no state leakage between tabs.
- [ ] Record settled drift under 4 px, one/five-route responsiveness, and companion fallback behavior.
- [ ] Inspect Network and safe diagnostics; confirm no searches, directions, objects, markers, edits, cookies, accounts, tiles, or private endpoints were read/transmitted.
- [ ] Keep public release clearance false without written approval and OSMF policy review.
