# OpenRailwayMap manual extension checklist

- [ ] Build/load unpacked and manually open `.org`, `www`, and `.app`; record redirects/final domains, versions, and library/candidate counts.
- [ ] Verify exact-domain detection and permission UI; test denial, click-to-grant, and remove access.
- [ ] Confirm hosted mode is **Companion map** while viewport/candidate ambiguity remains.
- [ ] Select route `356`; confirm solid bus routes, white casing, stops, direction, visibility, fit, and removal are visually distinct from railway symbology.
- [ ] Pan, zoom, resize sidebar, toggle host layers, open legends/popups, navigate within the site, and test full-screen. Confirm all host controls and attribution remain usable.
- [ ] Exercise layout/map changes; verify one root where fixture overlay is used and complete cleanup after navigation/revocation.
- [ ] Record drift as not applicable in companion mode, one/five-route responsiveness, domain-specific fallback reasons, and any iframe limitation.
- [ ] Inspect Network and safe diagnostics; confirm no railway layer settings, popups, markers, cookies, accounts, tiles, or private endpoints were read/transmitted.
- [ ] Keep public release clearance false without written approval.
