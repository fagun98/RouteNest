# Rightmove adapter

The Rightmove adapter is a disabled-by-default local prototype. It centralizes supported URL classification and a small set of semantic map-container signatures, but selects `companion-map` mode and never mounts the transparent overlay on live Rightmove.

## Supported classifications

- `/property-to-rent/map.html`: map page; safe container detection may run after permission.
- `/property-to-rent/find.html`: search-results page; the panel explains that the user may manually open Map view.
- Property details and every other page: unsupported.

Detection prefers `[data-testid="map"]`, then `[role="region"][aria-label="Map"]`, and requires a visible minimum-size element. These signatures live only in `apps/chrome-extension/src/adapters/rightmove/signatures.ts`. Minified class names, listing content, markers, iframe URLs, private state, network traffic, and tokens are never inspected.

The content controller handles initial detection, delayed mount, DOM replacement, SPA URL changes, resize/scroll scheduling, visibility changes, and idempotent cleanup. Detection returning a map does not authorize an overlay; the adapter handle remains a companion no-op and reports that limitation to the panel.

## Gates

Rightmove integration requires all of the following:

1. a build with `VITE_ENABLE_RIGHTMOVE_ADAPTER=true`;
2. retained written permission and legal review before treating `VITE_RIGHTMOVE_PERMISSION_CLEARED=true` as valid;
3. an explicit user click requesting `https://www.rightmove.co.uk/*`;
4. a supported page;
5. a future technically safe integration mode before any live overlay is implemented.

Production validation rejects a statically granted Rightmove host or content-script match. Revoking permission disables runtime state and causes RouteNest content cleanup. Automated tests use sanitized, neutral DOM shapes and the local simulator; live Rightmove stays outside CI.

See `rightmove-legal-and-permission-gate.md` and `rightmove-reconnaissance.md`.
