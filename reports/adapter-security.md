# Multi-site adapter security review

Automated and code-review results:

- Exact optional origins only; no `<all_urls>`, cookies, history, webRequest, or request interception permissions.
- Hosted domains are absent from `host_permissions` and static content scripts. User action precedes `chrome.permissions.request`, and access can be removed.
- No host search, POI, marker, accessibility, edit, routing, category, railway-layer, cookie, account, tile, or attribution data is collected.
- No host globals/private APIs, history prototype patches, `eval`, remote executable code, tile capture, or host DOM mutation are used.
- Messages use a discriminated, versioned Zod protocol. No main-world bridge is present.
- Network allowlist accepts only the configured public RouteNest API origin; fixture mode accepts no remote origin. No database connection URL or secret/service key is bundled.
- The overlay is pointer-transparent, namespaced, Shadow DOM isolated, and destroys observers, listeners, roots, and MapLibre resources.
- All five public-release flags default false; a store-ready build with any uncleared enabled adapter fails.

Final `make adapters-check` and `make secret-scan` results are recorded in `adapter-test-results.md`. Written hosted-site approval and live manual security/network observations remain pending.
