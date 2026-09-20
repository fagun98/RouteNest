# Wheelmap manual extension checklist

- [ ] Build/load unpacked, reload the extension, and refresh `https://wheelmap.org/` manually; record the final domain and versions.
- [ ] Verify RouteNest detects Wheelmap, displays the exact domain, and requests access only after the enable click. Test denial and remove access.
- [ ] Confirm hosted mode says **Companion map** unless a separately reviewed public viewport bridge exists.
- [ ] Search/select `356`; confirm variants/stops, direction, hide/show, stop visibility, fit, and removal.
- [ ] Pan, zoom, resize, open search panels and popups, try dense markers/mobile width, and navigate within the SPA. Confirm accessibility/place markers, map controls, and attribution remain clickable and unchanged.
- [ ] Exercise delayed map/layout changes, navigate away/back, and confirm no duplicate root and complete cleanup.
- [ ] Record integration mode, drift as not applicable in companion mode, one/five-route responsiveness, and fallback reason.
- [ ] Inspect Network and safe diagnostics; confirm no search, place, accessibility rating, marker, cookie, account, tile, or private endpoint data was read or transmitted.
- [ ] Keep public release clearance false without written approval.
