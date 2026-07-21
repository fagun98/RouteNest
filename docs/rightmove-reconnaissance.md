# Rightmove reconnaissance

Date: July 21, 2026. Scope: safe structural facts only. No listing content, marker contents, filters, account data, cookies, hidden tokens, or private endpoint responses were recorded.

## Pages inspected

- `https://www.rightmove.co.uk/property-to-rent.html`
- A London rental search flow through the visible human search controls
- `https://www.rightmove.co.uk/property-to-rent/find.html` (path only; listing content was not inspected)
- `https://www.rightmove.co.uk/property-to-rent/map.html`
- `https://www.rightmove.co.uk/c/terms-of-use/`

## Safe integration facts

- Rental search uses full-page navigation from the landing page to a search-options page, then to `/property-to-rent/find.html`.
- The results page exposed human-readable Map links whose destination path was `/property-to-rent/map.html`.
- The London map page mounted its map asynchronously. An immediate structural check found no exact map region; a check about 1.8 seconds later found the map.
- The strongest observed selector signature was `[data-testid="map"]`, backed by `[role="region"][aria-label="Map"]`.
- The mounted map occupied the visible main map area (observed near 1280 by 620 CSS pixels in the inspection viewport).
- The rendering surface was Google Maps-style canvas content. Six canvases and five iframe elements existed after the delayed mount; no iframe URL, map token, network traffic, marker, or private map state was inspected.
- On the dedicated draw-map page, the semantic map region was absolutely positioned with the host retaining interaction. A visual cookie dialog was rejected through its normal control before inspection.
- A forced narrow viewport in the inspection surface did not produce a reliable live responsive measurement, so narrow behavior is not claimed. The RouteNest-owned simulator provides deterministic narrow-layout coverage.
- Fixed minified class names were not adopted. Detection centralizes stable semantic signatures and verifies visibility and minimum size.

## Capability decision

Safe DOM detection is feasible. Accurate live viewport synchronization was not found through a documented public event or state surface, and the current terms block an unapproved overlay. The selected live mode is therefore `companion-map`. The synchronized overlay is implemented and tested only in the local sandbox.

Manual live testing remains blocked by written permission. No Rightmove-enabled extension build was installed or exercised on the live site.
